// Generate local PNG inputs. No pose weights are written to the images or the report.
import {createRequire} from 'node:module'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {drawFace} from '../../src/drawing.js'
import {pose,keys,single} from '../../src/rig.js'
const sharp=createRequire(import.meta.url)('sharp')
const output=fileURLToPath(new URL('../../output/',import.meta.url))
const out=path.join(output,'FaceTransfer-20')
const examples=[
 ['微笑',{zm:.68,oc:.42,zn:.23,ri:.08,fo:.15,fi:.07,me:.06}],
 ['露齿笑',{zm:.98,oc:.68,zn:.4,ls:.66,ri:.26,fo:.36,fi:.18,jaw:.16,part:.101,show:1,dimple:.35,dl:.12,pa:.04}],
 ['开怀大笑',{zm:1,oc:1,zn:.64,ls:.69,ri:.24,fo:.47,fi:.24,jaw:.80,part:.35,show:1,dimple:.32,dl:.41,pa:1,tight:.56,al:.3}],
 ['俏皮眨眼',{zm:.51,oc:.29,ri:.17,fo:.13,ls:.08,seal:.02},{pa:1,tight:.52,oc:.92,cs:.42,bd:.42,zm:.97,zn:.48,dimple:.5},{up:.33,fo:.57,arch:.32,fi:.22,zm:.38}],
 ['得意',{pa:.25,oc:.16,tight:.25,zm:.16,press:.15,gazeUp:.12},{zm:.04,cs:.28,bd:.12,gazeIn:.49},{zm:.96,ri:.1,dimple:.85,zn:.18,fo:.68,arch:.69,fi:.29,gazeOut:.56}],
 ['惊讶',{up:.95,fo:.9,fi:.98,arch:.3,gazeUp:.09,oo:.34,funnel:.66,oval:1,jaw:.74,part:.27,fallLip:.16}],
 ['惊恐',{fi:1,cs:.67,pr:.63,fo:.66,tail:.22,up:1,tight:.13,al:.36,da:.76,ri:.78,jaw:.7,part:.37,dl:.56,ls:.56,show:.75,rollD:.35,press:.23,gazeUp:.15}],
 ['疑惑',{press:.12,da:.2,shift:0},{fo:.88,arch:.87,fi:.64,up:.32,gazeIn:.5,gazeUp:.31,da:.04,ls:.12},{cs:.62,bd:.43,pa:.33,tight:.64,gazeOut:.51,gazeUp:.31,da:.51,shift:.32}],
 ['翻白眼',{pa:.05,fi:.09,fo:.08,up:.06,tight:.18,gazeUp:1,da:.22,press:.69,rollU:.27,rollD:.22},{gazeOut:.45},{gazeIn:.46}],
 ['沉思',{cs:.43,pr:.35,pa:.18,gazeUp:.72,oo:.48,press:.47,me:.48,seal:.2},{gazeOut:.79,shift:.76,da:.29,ls:.15,fo:.21,bd:.09},{gazeIn:.89,cs:.23,fi:.24,fo:.38,zm:.27}],
 ['愤怒',{cs:1,pr:1,bd:.64,fo:.24,up:.13,tight:.78,oc:.28,ma:.76,press:.98,ri:.27,da:.66,al:.47,me:.22,seal:.13}],
 ['怒吼',{cs:1,pr:.9,bd:.78,fo:.33,up:.9,al:.95,na:.48,ls:1,da:.44,ri:.53,ma:.6,jaw:1,dl:.87,part:.51,oval:.64,show:1,zn:.34}],
 ['厌恶',{cs:.56,pr:.76,oc:.68,fo:.09,da:.39,al:.52,na:.89,ls:.24,show:.96,me:.52,part:.16,tight:.51,ma:.24},{al:1,pa:.57,bd:.4,zn:.47,ls:1,dl:.36,da:.17},{al:.24,da:.62,ls:.13,pa:.08}],
 ['鼓腮',{puff:1,ma:.29,oo:.72,me:0,press:.47,da:.23,up:.27,bd:.26,cs:.35,fo:.05,rollU:.31,rollD:.3}],
 ['飞吻',{pa:1,oc:.35,tight:.13,fo:.25,fi:.14,oo:1,funnel:.85,seal:.048,oval:1,me:.47,liftLip:.17,zm:.11}],
 ['悲伤',{fi:1,cs:.64,pr:.26,tail:.76,da:.93,me:.65,pa:.4,oc:.09,gazeDown:.76,press:.12,oo:.08,rollD:.18}],
 ['担忧',{fi:.98,cs:.58,pr:.44,fo:.23,tail:.29,da:.48,up:.33,ri:.24,press:.27,me:.28,part:.19,dl:.13,show:.2},{gazeIn:.78,da:.32},{gazeOut:.81,da:.62}],
 ['哭泣',{fi:1,cs:.82,pr:.91,tail:.95,da:1,oc:1,tight:.84,pa:1,al:.51,ls:.6,me:.86,ri:.59,jaw:.38,dl:.34,part:.35,show:.38}],
 ['痛苦',{cs:1,pr:1,bd:.52,fo:.21,oc:1,pa:1,tight:1,ri:.87,al:.94,na:.69,ls:.87,ma:.65,da:.48,me:.36,press:.67,show:1,part:.17,dl:.26},{da:.69,jawSide:.42},{da:.28,zn:.41}],
 ['打哈欠',{fi:.45,fo:.22,pa:1,tight:.32,oc:.43,jaw:.98,part:.91,oo:.64,funnel:.48,oval:1,dl:.72,ls:.23,na:.4,fallLip:.19}],
]
const num=i=>String(i+1).padStart(2,'0')
const faces=examples.map(([name,shared,R={},L={}],i)=>{
  const p=pose()
  for(const s of ['R','L']){
    for(const [k,v] of Object.entries({...shared,...(s==='R'?R:L)})){
      if(!keys.includes(k)||v<0||v>1)throw Error(k)
      p[s][k]=v
    }
  }
  for(const k of keys)if(single(k)&&p.R[k]!==p.L[k])throw Error(k)
  return {name,n:num(i),p}
})
const root=(w,h,body,scale=1)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w*scale}" height="${h*scale}" viewBox="0 0 ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const dots=`<defs><pattern id="grid" patternUnits="userSpaceOnUse" width="17" height="17"><rect width="17" height="17" fill="#fff"/><circle cx="3.34" cy="15" r=".66" fill="#edf0f6"/></pattern></defs><rect width="348" height="431" fill="url(#grid)"/>`
const draw=({p,n})=>`<g transform="translate(171.75 17.56) scale(1.19121)">${drawFace(p,{id:'expr'+n})}</g>`
const png=(svg,path)=>sharp(Buffer.from(svg),{limitInputPixels:false}).png({compressionLevel:7}).toFile(path)
const family='Noto Sans CJK SC, Microsoft YaHei, PingFang SC, sans-serif'
function grid(scale){
 const w=1280,h=1200
 let s='<rect width="100%" height="100%" fill="#fff"/>'
 s+=`<g font-family="${family}"><text x="38" y="56" font-size="34" fill="#192b46" font-weight="bold">面部表情图谱</text><text x="1244" y="54" font-family="Helvetica Neue, Helvetica, sans-serif" font-size="22" text-anchor="end" font-weight="bold" fill="#3366d6" letter-spacing=".7">FaceTransfer  /  20</text></g><path d="M36 80H1244" stroke="#d7dee8" />`
 for(let j=0;j<3;j++)s+=`<path d="M36 ${358+j*274}H1244" stroke="#e8ebf0"/>`
 for(const [i,f] of faces.entries()){
   const x=148+(i%5)*246,y=89+Math.floor(i/5)*274
   s+=`<g transform="translate(${x} ${y})"><g transform="scale(.546) translate(-171.75 -6)">${draw(f)}</g>
   <text x="0" y="250" font-size="20" font-family="${family}" fill="#27374d" text-anchor="middle"><tspan font-family="Helvetica Neue, Helvetica, sans-serif" fill="#5c78a5" font-weight="500" font-size="17">${f.n}</tspan><tspan dx="8">${f.name}</tspan></text></g>`
 }
 return root(w,h,s,scale)
}
await mkdir(out,{recursive:true})
for(const f of faces){
  const file=path.join(out,f.n+'-'+f.name+'.png')
  await png(root(348,431,dots+draw(f),4),file)
}
await png(grid(2),path.join(output,'FaceTransfer-20.png'))
console.log('Generated '+faces.length+' synthetic portraits in '+out)
