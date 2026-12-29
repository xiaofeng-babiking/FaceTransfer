import {open, stat} from 'node:fs/promises'
import {isAbsolute} from 'node:path'
import sharp from 'sharp'
import {fitAtlasBitmap} from '../src/atlas.js'
import {drawFace} from '../src/drawing.js'
import {estimate, measure} from '../src/inverse.js'

const limit = 16 * 1024 * 1024
export const maxInputLength = 4 * Math.ceil(limit / 3) + 32
const formats = new Set(['png', 'jpeg', 'webp'])

async function imageBytes(input) {
  let bytes
  if (input.startsWith('data:')) {
    const prefix = /^data:image\/(png|jpeg|webp);base64,/i.exec(input)
    if (!prefix) throw Error('Use a PNG, JPEG or WebP base64 image data URI.')
    const payload = input.slice(prefix[0].length)
    if (payload.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload))
      throw Error('Invalid base64 image.')
    bytes = Buffer.from(payload, 'base64')
  } else {
    if (!isAbsolute(input) || input.length > 4096)
      throw Error('Expected a local absolute image path or an image data URI. URLs are disabled.')
    const info = await stat(input).catch(()=>null)
    if (!info?.isFile()) throw Error('Image file not found or not a regular file.')
    if (info.size > limit) throw Error('Image exceeds 16 MiB.')
    const file = await open(input, 'r')
    try {
      const buffer = Buffer.alloc(info.size)
      let offset = 0
      while (offset < buffer.length) {
        const {bytesRead} = await file.read(buffer, offset, buffer.length - offset)
        if (!bytesRead) throw Error('Image changed while reading. Please retry.')
        offset += bytesRead
      }
      bytes = buffer
    } finally {
      await file.close()
    }
  }
  if (bytes.length > limit) throw Error('Image exceeds 16 MiB.')
  const isPNG = bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
  const isJPEG = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  const isWebP = bytes.toString('latin1',0,4) === 'RIFF' && bytes.toString('latin1',8,12) === 'WEBP'
  if (!isPNG && !isJPEG && !isWebP) throw Error('Only PNG, JPEG and WebP images are supported.')
  return bytes
}

const resize = size => ({width:size, height:size, fit:'inside', withoutEnlargement:true})
const pngURI = bytes => 'data:image/png;base64,' + bytes.toString('base64')

export async function analyze(image, browser, withReference = false) {
  const bytes = await imageBytes(image)
  const input = sharp(bytes, {limitInputPixels: 40_000_000, failOn:'error'}).autoOrient()
  const meta = await input.metadata()
  if (!formats.has(meta.format) || meta.pages > 1) throw Error('Choose one still PNG, JPEG or WebP image.')
  const {data, info} = await input.clone().resize(resize(1920)).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const atlas = fitAtlasBitmap(data, info.width, info.height)
  if (atlas) {
    const reference = withReference ? {
      uri: pngURI(await input.resize(resize(900)).png().toBuffer()),
      drawing: true, data: {landmarks:atlas.landmarks}
    } : null
    return {pose:atlas.values, method:'illustration', faces:1, warnings:[], reference}
  }

  // Only decoded, resized pixels enter the local photo detector, never the
  // original file, path or metadata. Photos and drawings share the same rig.
  const uri = pngURI(await input.resize(resize(1600)).png().toBuffer())
  const result = await browser.detect(uri)
  const pose = estimate(result.fitData)
  const warnings = []
  if (result.data.count > 1) warnings.push('Multiple faces detected. The most prominent face was used.')
  if (Math.abs(measure(result.fitData).yaw) > .42) warnings.push('Large head turn. Use a frontal image for better accuracy.')
  return {pose, method:'photo', faces:result.data.count, warnings,
    reference:withReference ? {...result, uri} : null}
}

export async function renderPNG(pose, dissect = false) {
  const body = drawFace(pose, {dissect, arrows:dissect})
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1050" ' +
    'viewBox="-150 0 300 350" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="-150" width="300" height="350" fill="white"/>' + body + '</svg>'
  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  return {type:'image', mimeType:'image/png', data:png.toString('base64')}
}
