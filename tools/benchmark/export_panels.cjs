// Render the three-column report to standalone image panels and a compact preview.
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const root=path.resolve(__dirname,'../../output')
const dest=path.join(root,'FaceTransfer-20-results')
const rows=JSON.parse(fs.readFileSync(path.join(dest,'results.json'),'utf8'))
const folder=path.join(dest,'panels')
fs.mkdirSync(folder,{recursive:true})
const url=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>
*{box-sizing:border-box}body{margin:0;background:white;color:#192b44;font-family:-apple-system,'PingFang SC',sans-serif;font-variant-numeric:tabular-nums}
article{padding:0 18px 13px}header{display:flex;align-items:center;gap:14px;font-size:22px;font-weight:600;border-bottom:1px solid #dee6f0;padding:15px 10px}
strong{padding:4px 9px;color:#225ddb;background:#edf4ff;border-radius:6px;font-size:17px}
header div{margin-left:auto;display:flex;align-items:center;font-size:16px;gap:10px;color:#63778f;font-weight:450}b{color:#205dda;font-weight:650}
section{display:grid;grid-template-columns:repeat(3,1fr);margin-top:15px}
figure{margin:0;text-align:center;font-size:17px;font-weight:550;color:#485d77}
figure+figure{border-left:1px solid #e5ebf2}
figure i{display:inline-block;margin:0 8px 2px 0;width:9px;height:9px;border-radius:100%;background:#96a6bb}
figure:nth-child(2) i{background:#e67865}figure:nth-child(3) i{background:#2e68df}
img{display:block;width:91%;margin:0 auto}
</style></html>`
function rowHTML({id,name,file,before,after}){
 const paths=[path.join(root,'FaceTransfer-20',file),path.join(dest,'after',id+'-muscles.png'),path.join(dest,'after',id+'-face.png')]
 const cols=['原图','肌肉位移图','轮廓拟合结果'].map((label,i)=>`<figure><i></i>${label}<img src="${url(paths[i])}"></figure>`).join('')
 return `<article><header><strong>${id}</strong>${name}<div>通用拟合 <span>${before.error.toFixed(2)}%</span> → 轮廓拟合 <b>${after.error.toFixed(2)}%</b></div></header><section>${cols}</section></article>`
}
async function run(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined})
 try{
  for(const multi of [false,true]){
   const page=await browser.newPage({viewport:{width:1080,height:440},deviceScaleFactor:multi?1:2})
   await page.setContent(html)
   const batches=multi?[rows.filter(r=>['04','12','19'].includes(r.id))]:rows.map(r=>[r])
   for(const batch of batches){
    await page.evaluate(async markup=>{
      document.body.innerHTML=markup
      await Promise.all([...document.images].map(img=>img.decode()))
      await document.fonts.ready
    },batch.map(rowHTML).join(''))
    const filename=multi?path.join(root,'FaceTransfer-20-preview.png'):path.join(folder,batch[0].file)
    await page.screenshot({path:filename,fullPage:true})
   }
   await page.close()
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
