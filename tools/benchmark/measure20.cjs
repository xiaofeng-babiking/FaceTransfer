/*
 * Start python3 tools/server.py in the project root, then run in another terminal
 *   node tools/benchmark/generate20.mjs
 *   node tools/benchmark/measure20.cjs before
 *   node tools/benchmark/measure20.cjs after
 * Both runs use the same local server, UI, renderer and export pipeline.
 * Only the first run bypasses the synthetic drawing detector.
 */
const {chromium}=require('playwright')
const sharp=require('sharp')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')

const root=path.resolve(__dirname,'../..')
const source=path.join(root,'output/FaceTransfer-20')
const output=path.join(root,'output/FaceTransfer-20-results')
const phase=process.argv[2]
assert.ok(['before','after'].includes(phase),'Specify before or after')
const dest=path.join(output,phase)
const reportPath=path.join(output,'results.json')
const regions={brows:[-96,77,96,129],eyes:[-96,129,96,177],mouth:[-83,212,83,321]}
// Fixed transform of the reference image canvas. This registration is used
// only to measure the returned SVG, never as an input to the inverse solver.
const x0=171.75,y0=17.56,scale=1.19121,res=4,width=348*res,height=431*res
const xml=inner=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 348 431" width="${width}" height="${height}" stroke-linecap="round" stroke-linejoin="round"><rect width="348" height="431" fill="white"/><g transform="translate(${x0} ${y0}) scale(${scale})">${inner}</g></svg>`

async function render(svg,file){
  assert.ok(svg.includes('<path')&&!/NaN|undefined|Infinity/.test(svg),'Invalid SVG')
  const info=await sharp(Buffer.from(xml(svg))).removeAlpha().png().toFile(file)
  assert.equal(info.width,width)
  assert.equal(info.height,height)
}

async function getPixels(file){
  const {data,info}=await sharp(file).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[width,height,3])
  return data
}

async function measure(original,recovered){
  const [a,b]=await Promise.all([original,recovered].map(getPixels))
  const errors={}
  const start=(v,origin)=>Math.ceil((origin+v*scale)*res-.5)
  const percent=(difference,samples)=>+(100*difference/(255*samples)).toFixed(6)
  let total=0,count=0
  for(const [region,[left,top,right,bottom]] of Object.entries(regions)){
    const l=start(left,x0),r=start(right,x0),t=start(top,y0),end=start(bottom,y0)
    const samples=3*(r-l)*(end-t)
    let difference=0
    for(let y=t;y<end;y++){
      const stop=3*(width*y+r)
      for(let i=3*(width*y+l);i<stop;i++)difference+=Math.abs(a[i]-b[i])
    }
    errors[region]=percent(difference,samples)
    total+=difference
    count+=samples
  }
  return {error:percent(total,count),...errors}
}

async function download(page,kind){
  await page.click('#export')
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-save="'+kind+'"]')])
  const contents=fs.readFileSync(await file.path(),'utf8')
  await file.delete()
  return contents
}

async function runCase(page,{file,id}){
  const original=path.join(source,file)
  const prefix=path.join(dest,id)
  // Clearing the reference and resetting the pose prevent a failed upload
  // from leaving the last successful result in the exported measurements.
  if(await page.isVisible('#remove'))await page.click('#remove')
  await page.click('#reset')
  await page.setInputFiles('#file',original)
  await page.waitForFunction(()=>!document.querySelector('#drop').disabled)
  const notice=await page.innerText('#notice')
  assert.ok(!(await page.isVisible('#notice.error'))&&await page.isVisible('#remove'),notice)
  if(phase==='after')assert.match(notice,/模拟脸/,file+' did not use the native contour fit')
  else assert.doesNotMatch(notice,/模拟脸/,file+' bypass failed')
  assert.equal(await page.innerText('#poseLabel'),'照片反推',notice)
  const preview=await page.locator('#face').innerHTML()
  const vectors=await download(page,'json')
  const result=JSON.parse(vectors)
  assert.equal(result.controls.length,74)
  assert.equal(result.label,'照片反推')
  for(const {weight,dx,dy} of result.controls)assert.ok([weight,dx,dy].every(Number.isFinite))
  // FaceTransfer's SVG export invokes drawFace(p,{dissect:true,arrows:true})
  // with the unrounded fit. No slider quantization or active handles.
  const svg=await download(page,'svg')
  const anatomy=svg.match(/^<svg [^>]*>([\s\S]*)<\/svg>\s*$/)?.[1]
  assert.ok(anatomy&&!anatomy.includes('class="pin"'))
  fs.writeFileSync(prefix+'.json',vectors)
  fs.writeFileSync(prefix+'-face.svg',xml(preview))
  await Promise.all([render(preview,prefix+'-face.png'),render(anatomy,prefix+'-muscles.png')])
  return measure(original,prefix+'-face.png')
}

async function main(){
  const prior=fs.existsSync(reportPath)?JSON.parse(fs.readFileSync(reportPath,'utf8')):[]
  const cases=fs.readdirSync(source).sort().filter(f=>/^\d\d-.+\.png$/.test(f)).map(file=>{
    const item={id:file.slice(0,2),name:file.slice(3,-4),file}
    const last=prior.find(r=>r.file===file)
    const other=phase==='before'?'after':'before'
    if(last?.[other])item[other]=last[other]
    return item
  })
  assert.equal(cases.length,20)
  assert.equal(new Set(cases.map(c=>c.id)).size,20)
  fs.mkdirSync(dest,{recursive:true})
  const url=new URL(process.env.FACETRANSFER_URL||'http://127.0.0.1:5182/')
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Use a local FaceTransfer development server')
  const atlas=new URL('src/atlas.js',url)
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:860},acceptDownloads:true})
    page.setDefaultTimeout(15000)
    await page.route('**/*',route=>{
      const resource=new URL(route.request().url())
      if(resource.origin!==url.origin)return route.abort()
      if(phase==='before'&&resource.pathname===atlas.pathname){
        return route.fulfill({contentType:'text/javascript',body:'export function fitAtlasBitmap(){return null}'})
      }
      return route.continue()
    })
    page.on('pageerror',err=>console.error(err.message))
    await page.goto(url.href)
    const failures=[]
    for(const item of cases){
      try{
        item[phase]=await runCase(page,item)
        console.log(item.file,JSON.stringify(item[phase]))
      }catch(e){
        failures.push({file:item.file,message:e.message})
        console.error(item.file,e.message)
        await page.reload()
      }
    }
    const log=path.join(dest,'errors.json')
    if(failures.length){
      fs.writeFileSync(log,JSON.stringify(failures,null,2))
      throw Error(failures.length+' failed uploads or exports. See '+log)
    }
    if(fs.existsSync(log))fs.unlinkSync(log)
    fs.writeFileSync(reportPath,JSON.stringify(cases,null,2)+'\n')
    const average=key=>+(cases.reduce((sum,c)=>sum+c[phase][key],0)/cases.length).toFixed(6)
    console.log(phase,Object.fromEntries(['error',...Object.keys(regions)].map(key=>[key,average(key)])))
  }finally{
    await browser.close()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
