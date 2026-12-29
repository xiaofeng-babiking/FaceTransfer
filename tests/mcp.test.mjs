import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

const preview = process.env.FACETRANSFER_TEST_PREVIEW === '1'
const server = fileURLToPath(new URL('../mcp/server.js', import.meta.url))
const getControl = (controls, key, side) => controls.find(c => c.key === key && c.side === side)

test('MCP stdio round trip from displacement to portrait, fitting, edits and scoring', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'face-transfer-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const client = new Client({name: 'facetransfer-test', version: '1.0.0'})
  t.after(() => client.close())
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [server], cwd: dir,
    env: {FACETRANSFER_VISUALIZE: preview ? '1' : '0'}
  }))
  const {tools} = await client.listTools()
  assert.deepEqual(tools.map(tool => tool.name).sort(),
    ['analyze_expression', 'compare_expressions', 'render_expression'])

  async function call(name, args, count) {
    const result = await client.callTool({name, arguments: args})
    assert.ok(!result.isError, result.content.find(c => c.type === 'text')?.text)
    assert.ok(result.content.some(c => c.type === 'text' && c.text.length))
    const images = result.content.filter(c => c.type === 'image')
    assert.equal(images.length, count)
    for (const image of images) {
      assert.equal(image.mimeType, 'image/png')
      assert.equal(Buffer.from(image.data, 'base64').readUInt32BE(), 0x89504e47)
    }
    return {...result.structuredContent, images: images.map(c => 'data:image/png;base64,' + c.data)}
  }

  const smile = await call('render_expression', {controls: [
    {key: 'zm', side: 'R', dx: -9.75, dy: -14.25},
    {key: 'zm', side: 'L', dx: 9.75, dy: -14.25}
  ]}, 1)
  assert.equal(getControl(smile.controls, 'zm', 'R').weight, .75)
  assert.equal(smile.visualized, preview)
  const image = join(dir, 'smile.png')
  await writeFile(image, Buffer.from(smile.images[0].split(',')[1], 'base64'))

  const fit = await call('analyze_expression', {image, visualize: false}, 2)
  assert.equal(fit.visualized, false)
  assert.deepEqual(fit.images.map(uri => uri.startsWith('data:image/png;base64,')), [true,true])
  assert.equal(fit.controls.length, 74)
  assert.ok(fit.controls.every(c => [c.x, c.y, c.dx, c.dy, c.weight].every(Number.isFinite)))
  assert.ok(getControl(fit.controls, 'zm', 'L').dy < 0)
  assert.ok(fit.images[0] !== fit.images[1])
  const replay = await call('render_expression', {controls: fit.controls}, 1)
  assert.ok(fit.images[1] === replay.images[0], 'Replaying an unedited fit must give the very same PNG')
  assert.deepEqual(fit.controls, replay.controls)
  const changed = await call('render_expression', {
    poseId: fit.poseId, visualize: preview, overrides: [{key: 'jaw', side: 'C', weight: .9}]
  }, 1)
  assert.equal(getControl(changed.controls, 'jaw', 'C').dy, 18)
  assert.deepEqual(getControl(changed.controls, 'zm', 'L'), getControl(replay.controls, 'zm', 'L'))
  assert.ok(replay.images[0] !== changed.images[0])

  assert.equal(changed.visualized, preview)
  for (const args of [
    {poseId:'unknown'},
    {poseId:fit.poseId,controls:[]},
    {controls:[{key:'zm',side:'L',dx:1}]}
  ]) assert.equal((await client.callTool({name:'render_expression', arguments:args})).isError,true)
  for (const image of ['https://example.org/image.jpg','data:image/png;base64,Zm9v',server]) {
    const result = await client.callTool({name:'analyze_expression', arguments:{image}})
    assert.equal(result.isError, true)
  }
  const bad = await client.callTool({name: 'render_expression', arguments: {
    controls: [{key: 'unknown', side: 'L', weight: .3}]
  }})
  assert.equal(bad.isError, true)
  const compare = imageB => call('compare_expressions', {imageA: image, imageB}, 0)
  const same = await compare(smile.images[0])
  assert.equal(same.score, 100)
  assert.equal('visualized' in same, false)
  const recovered = await compare(fit.images[1])
  const edited = await compare(changed.images[0])
  assert.ok(edited.score >= 0 && edited.score < recovered.score && recovered.score <= 100)
  assert.ok(edited.regions.mouth < same.regions.mouth)
})
