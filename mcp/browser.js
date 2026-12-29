import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

// This origin is virtual. Playwright serves the checkout from memory/disk and
// blocks every other request. No listening port, hosted page or browser profile.
const origin = 'https://facetransfer.invalid/'
const files = /^(?:index\.html|src\/[\w-]+\.(?:js|css|svg)|vendor\/(?:face_landmarker\.task|vision_bundle\.mjs|vision_wasm_internal\.(?:js|wasm)))$/
const types = {js:'text/javascript', mjs:'text/javascript', wasm:'application/wasm', task:'application/octet-stream'}

async function launch(headless) {
  const options = {headless, timeout:12000}
  try {
    if (process.env.CHROME_PATH)
      return await chromium.launch({...options, executablePath:process.env.CHROME_PATH})
    try {
      return await chromium.launch(options)
    } catch {
      return await chromium.launch({...options, channel:'chrome'})
    }
  } catch {
    throw Error('Chrome unavailable. Run npx playwright install chromium or set CHROME_PATH.' +
      (headless ? '' : ' A desktop session is required for visualization.'))
  }
}

async function openPage(headless) {
  const browser = await launch(headless)
  try {
    const context = await browser.newContext({serviceWorkers:'block', viewport:headless ? {width:800,height:600} : null})
    await context.route('**/*', async route => {
      const url = route.request().url()
      const name = url.slice(origin.length) || 'index.html'
      if (!url.startsWith(origin) || !files.test(name)) return route.abort()
      if (headless && name === 'index.html')
        return route.fulfill({contentType:'text/html', body:'<!DOCTYPE html><title>FaceTransfer</title>'})
      await route.fulfill({path:fileURLToPath(new URL('../'+name,import.meta.url)), contentType:types[name.split('.').pop()]})
    })
    const page = await context.newPage()
    await page.goto(origin)
    if (!headless) {
      await page.locator('#presets button').first().waitFor({timeout:6000})
      await page.evaluate(()=>{document.title = 'FaceTransfer · MCP'})
    }
    return {browser, page}
  } catch (error) {
    await browser.close()
    throw error
  }
}

export class LocalBrowser {
  // A hidden model and a separate interactive tab prevent comparisons and
  // nonvisual requests from mutating the user's current edit.
  async page(headless) {
    const key = headless ? 'detector' : 'viewer'
    const existing = this[key]
    if (existing && !existing.page.isClosed() && existing.browser.isConnected()
        && existing.page.url() === origin) return existing.page
    await existing?.browser.close()
    const next = this[key] = await openPage(headless)
    next.page.once('close', () => {
      if (this[key] === next) this[key] = undefined
      next.browser.close().catch(()=>{})
    })
    return next.page
  }

  async detect(uri) {
    const page = await this.page(true)
    const result = await page.evaluate(async uri => {
      const {detectForFit} = await import('./src/detector.js')
      const img = new Image()
      img.src = uri
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      canvas.getContext('2d', {willReadFrequently:true}).drawImage(img, 0, 0)
      try {
        return await detectForFit(canvas)
      } catch (error) {
        return {error:error.message}
      }
    }, uri)
    if (result.error) throw Error(result.error)
    return result
  }

  async show(pose, reference = null) {
    const page = await this.page(false)
    await page.evaluate(async ({pose, reference}) => {
      const {showExpression} = await import('./src/app.js')
      if (reference) {
        const img = new Image()
        img.src = reference.uri
        await img.decode()
        delete reference.uri
        reference.image = img
      }
      showExpression(pose, reference)
    }, {pose, reference})
    await page.bringToFront()
  }

  async close() {
    await Promise.allSettled([this.detector, this.viewer].map(item=>item?.browser.close()))
  }
}
