import {randomUUID} from 'node:crypto'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {keys, vectors} from '../src/rig.js'
import {LocalBrowser} from './browser.js'
import {poseFromControls} from './controls.js'
import {analyze, maxInputLength, renderPNG} from './images.js'
import {comparePoses} from './similarity.js'

const server = new McpServer({name:'facetransfer', version:'1.0.0'})
const browser = new LocalBrowser()
const autoShow = process.argv.includes('--visualize') || /^(1|true)$/i.test(process.env.FACETRANSFER_VISUALIZE ?? '')
const poses = new Map()
const image = z.string().min(1).max(maxInputLength).describe(
  'Absolute local path or data:image/png;base64,... URI. PNG, JPEG or WebP. Up to 16 MiB and 40 MP. No web URLs.')
const visualize = z.boolean().optional().describe(
  'Update the reusable, interactive FaceTransfer window. False leaves the window untouched. Defaults to the server setting (off unless enabled).')
const record = z.strictObject({
  key:z.enum(keys), side:z.enum(['L','R','C']),
  dx:z.number().optional(), dy:z.number().optional(), weight:z.number().min(0).max(1).optional(),
  name:z.string().max(100).optional(), x:z.number().optional(), y:z.number().optional()
})
const controls = z.array(record).max(74)
const score = z.number().min(0).max(100)
const expressionOutput = {
  format:z.literal('FaceTransfer/2'), poseId:z.string(), controls:z.array(record.required()).length(74),
  coordinates:z.object({width:z.number(),height:z.number(),positiveX:z.string(),positiveY:z.string(),side:z.string()}),
  images:z.array(z.string()), visualized:z.boolean(), warnings:z.array(z.string())
}
const coordinates = {width:300,height:350,positiveX:'right',positiveY:'down',side:'anatomical L/R, C=center'}
const annotations = {destructiveHint:false, openWorldHint:false}
const response = (data, images=[]) => ({
  structuredContent:data,
  content:[{type:'text', text:JSON.stringify(data)}, ...images]
})

// Serialize the shared detector and interactive preview. An unsuccessful call
// must not prevent later edits, or leave a rejected promise on the queue.
let pending = Promise.resolve()
function tool(name, options, fn) {
  server.registerTool(name, options, (args, extra) => {
    const next = pending.then(async () => {
      extra.signal.throwIfAborted()
      return fn(args)
    })
    pending = next.catch(()=>{})
    return next
  })
}

async function expressionResult(result, show) {
  const {warnings, method, faces, reference} = result
  // Always draw the precise state a client can reconstruct from the rounded
  // wire format. Replaying controls without edits must reproduce the same PNG.
  const controls = vectors(result.pose)
  const {pose} = poseFromControls(controls)
  const images = method ? ['muscles','expression'] : ['expression']
  const pngs = await Promise.all(images.map(kind=>renderPNG(pose, kind==='muscles')))
  const poseId = randomUUID()
  const data = {format:'FaceTransfer/2', poseId, controls, coordinates,
    images, visualized:false, warnings, ...(method ? {method,faces} : {})}
  if (show) {
    try {
      await browser.show(pose, reference)
      data.visualized = true
    } catch (error) {
      warnings.push('Preview unavailable: '+error.message.split('\n')[0])
    }
  }
  // Retain only the last 32 control arrays, never the input photos.
  poses.set(poseId, data.controls)
  if (poses.size > 32) poses.delete(poses.keys().next().value)
  return response(data, pngs)
}

tool('analyze_expression', {
  title:'反推表情和肌肉位移',
  description:'Fit the main face in a photo or FaceTransfer portrait. Returns 74 estimated 2D rig offsets (model units), a muscle map PNG, then an expression PNG. Use poseId for edits. These are illustrative controls, not physical measurements.',
  inputSchema:{image, visualize},
  outputSchema:{...expressionOutput, method:z.enum(['illustration','photo']), faces:z.number().int()},
  annotations
}, async ({image, visualize = autoShow}) =>
  expressionResult(await analyze(image, browser, visualize), visualize))

tool('render_expression', {
  title:'从位移向量渲染表情',
  description:'Render an expression PNG from controls OR a recent poseId. Each record takes key, anatomical side (C for center), and either dx + dy or weight [0,1]. Offsets are projected onto each pull axis and take precedence. Apply sparse overrides for fine edits.',
  inputSchema:{
    controls:controls.optional().describe('Full or sparse controls. Unspecified channels start at neutral. [] gives the neutral face.'),
    poseId:z.string().min(1).max(64).optional().describe('Instead of controls, reuse one of the last 32 results in this server session.'),
    overrides:controls.optional().describe('Only the channels to change. Example: [{"key":"jaw","side":"C","weight":0.45}]'),
    visualize
  },
  outputSchema:expressionOutput, annotations
}, async ({controls, poseId, overrides, visualize = autoShow}) => {
  if ((controls === undefined) === (poseId === undefined)) throw Error('Supply exactly one of controls or poseId.')
  const base = controls ?? poses.get(poseId)
  if (!base) throw Error('Expired or unknown poseId. Supply the saved controls or analyze the image again.')
  return expressionResult(poseFromControls(base, overrides), visualize)
})

tool('compare_expressions', {
  title:'比较两张图片的表情相似度',
  description:'Compare fitted expressions, ignoring identity and background. Returns a heuristic score and four regional scores, 0–100 (higher = more similar). Never opens or modifies the preview.',
  inputSchema:{imageA:image, imageB:image},
  outputSchema:{score, regions:z.object({brows:score, eyes:score, mouth:score, cheeks:score}),
    warnings:z.array(z.string())},
  annotations:{...annotations,readOnlyHint:true}
}, async ({imageA, imageB}) => {
  const a = await analyze(imageA, browser)
  const b = imageA === imageB ? a : await analyze(imageB, browser)
  return response({...comparePoses(a.pose, b.pose),
    warnings:[...a.warnings.map(w=>'A: '+w), ...b.warnings.map(w=>'B: '+w)]})
})

const transport = new StdioServerTransport(process.stdin, process.stdout, {maxBufferSize:2 * maxInputLength + 65536})
async function stop() {
  await pending
  await browser.close()
  await server.close()
}
process.stdin.once('end', stop)
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
await server.connect(transport)
