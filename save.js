import {drawFace} from './drawing.js'
import {vectors} from './rig.js'
const header='xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round"'
function standalone(p){
  return `<svg ${header} viewBox="-150 0 300 350" width="900" height="1050"><title>FaceTransfer · 肌肉位移图</title>${drawFace(p,{dissect:true,arrows:true})}</svg>`
}
async function picture(p,label,roll){
  const img=new Image()
  const pair=(x,title,dissect)=>`<g transform="translate(${x},75)"><text x="0" y="-26" font-size="24" font-weight="600" text-anchor="middle">${title}</text><g transform="scale(1.85)">${drawFace(p,{dissect,arrows:true,roll})}</g></g>`
  const doc=`<svg ${header} width="2400" height="1550" viewBox="0 0 1200 775" font-family="sans-serif" fill="#1f344b">
  <rect width="1200" height="775" fill="white"/><path d="M600 30V705M35 704H1165" stroke="#dee6ef"/>
  ${pair(300,'肌肉位移图',true)}${pair(900,'表情预览',false)}
  <text x="42" y="748" font-size="22" font-weight="600" fill="#2663ee">FaceTransfer　/　${label}</text>
  <text x="1158" y="748" font-size="18" text-anchor="end" fill="#728399">模型示意 · 箭头表示位移方向</text></svg>`
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(doc)
  await img.decode()
  const c=document.createElement('canvas');c.width=2400;c.height=1550
  c.getContext('2d').drawImage(img,0,0)
  return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('Canvas export failed'))))
}
export async function save(kind,p,label,roll=0){
  let blob
  if(kind==='png')blob=await picture(p,label,roll)
  if(kind==='svg')blob=new Blob([standalone(p)],{type:'image/svg+xml'})
  if(kind==='json'){
    const data={format:'FaceTransfer/2',label,previewRollDegrees:roll,reference:'neutral',coordinates:{width:300,height:350,unit:'model units',positiveX:'right',positiveY:'down',side:'anatomical L/R, C=center'},
      note:'Estimated 2D rig handle offsets, not physical measurements.',controls:vectors(p)}
    blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='FaceTransfer-'+label+'.'+kind
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
