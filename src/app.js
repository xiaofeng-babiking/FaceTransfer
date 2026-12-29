import {nearestMuscle} from './hit.js'
import {channels,keys,presets,clamp,pose,set,single,vectors} from './rig.js'
import {estimate,measure} from './inverse.js'
import {fitAtlasBitmap} from './atlas.js'
import {drawFace} from './drawing.js'
import {mood,icon} from './icons.js'
import {detectForFit} from './detector.js'
import {save} from './save.js'

const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const get=id=>document.getElementById(id)
const on=(id,fn)=>get(id).addEventListener('click',fn)
const pressed=(el,yes)=>el.setAttribute('aria-pressed',String(yes))
const svg=get('muscles'), preview=get('face'), presetsEl=get('presets')
const clone=x=>structuredClone(x)
let p=pose('喜'), current='喜', selected='zm', side='R', linked=true, filter='全部'
let angle=0
const previewAngle=()=>get('tilt').checked?angle:0
let drag=null, change=null, ticket=0, photo=null, neutral=null, timer
const back=[],forward=[]
const labels={放松:'放松',喜:'喜 · 微笑',怒:'怒 · 凝视',哀:'哀 · 悲伤',乐:'乐 · 大笑'}
function message(str){
  get('toast').textContent=str;get('toast').hidden=false
  clearTimeout(timer);timer=setTimeout(()=>get('toast').hidden=true,2400)
}
all('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const snapshot=()=>({p:clone(p),current,side,selected,angle})
function commit(before){
  if(!before||(before.current===current&&angle===before.angle&&JSON.stringify(p)===JSON.stringify(before.p)))return
  back.push(before);if(back.length>70)back.shift()
  forward.length=0;updateActions()
}
function updateActions(){get('undo').disabled=!back.length;get('redo').disabled=!forward.length}
function undo(from,to){
  if(!from.length||drag)return
  cancelPendingRead()
  to.push(snapshot())
  const prev=from.pop()
  p=prev.p;angle=prev.angle;current=prev.current;side=prev.side;selected=prev.selected
  ensureRow();paint();updateActions()
}
on('undo',()=>undo(back,forward));on('redo',()=>undo(forward,back))
function choose(values,label,muscle){
  if(label!=='照片反推')cancelPendingRead()
  const before=snapshot()
  p=clone(values);current=label;angle=label==='照片反推'?photo?.angle||0:0;selected=muscle||keys.reduce((a,b)=>Math.max(p.R[a],p.L[a])>=Math.max(p.R[b],p.L[b])?a:b)
  side=p.L[selected]>p.R[selected]?'L':'R'
  filter='全部';list();ensureRow();commit(before);paint()
}
for (const name of Object.keys(presets)){
  const btn=document.createElement('button')
  btn.innerHTML=mood(name)+name;btn.dataset.preset=name
  btn.onclick=()=>choose(pose(name),name)
  presetsEl.appendChild(btn)
}
on('reset',()=>choose(pose(),'放松'))
on('clearOne',()=>{cancelPendingRead();const prev=snapshot();set(p,selected,side,0,linked);current='自定义';commit(prev);paint()})
get('sync').onchange=()=>{linked=get('sync').checked;paint()}
for(const value of ['全部','眉眼','鼻颊','口颏']){
  const btn=document.createElement('button')
  btn.textContent=value
  btn.onclick=()=>{filter=value;list();if(!get('row-'+selected))selected=rows[0].dataset.k;paint()}
  get('filters').appendChild(btn)
}
all('.sideChoice button').forEach(b=>b.onclick=()=>{side=b.dataset.side;paint()})
let rows=[]
function list(){
  const box=get('sliders')
  box.replaceChildren()
  all('#filters button').forEach(b=>pressed(b,b.textContent===filter))
  rows=keys.filter(k=>filter==='全部'||filter===channels[k][2]).map(k=>{
    const el=document.createElement('div')
    el.className='slider';el.id='row-'+k;el.dataset.k=k
    const name=channels[k][0]
    el.innerHTML=`<div><button type="button">${name}</button><label class="number"><input type="number" step="0.1" min="0" max="100" id="num-${k}" aria-label="${name}百分比">%</label></div><input aria-label="${name}强度" type="range" id="val-${k}" min="0" max="100" step="0.1">`
    const range=el.querySelector('input[type=range]'),number=el.querySelector('input[type=number]')
    function adjust(value){
      cancelPendingRead()
      if(!change)change=snapshot()
      selected=k;current='自定义'
      set(p,k,side,Math.round(value*10)/1000,linked,change.p);paint()
    }
    number.onfocus=()=>{change=snapshot();selected=k;paint();number.select()}
    number.oninput=()=>{if(Number.isFinite(number.valueAsNumber))adjust(number.valueAsNumber)}
    number.onblur=()=>{commit(change);change=null;number.value=(100*p[side][k]).toFixed(1)}
    number.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();number.blur()}
      if(e.key==='Escape'&&change){p=change.p;current=change.current;number.blur();paint()}
    }
    el.onclick=()=>{selected=k;paint()}
    range.onpointerdown=()=>{change=snapshot();selected=k;paint()}
    range.onkeydown=()=>{if(!change)change=snapshot()}
    range.oninput=()=>adjust(range.valueAsNumber)
    range.onchange=range.onblur=range.onpointercancel=range.onpointerup=()=>{commit(change);change=null}
    box.appendChild(el)
    return el
  })
  box.scrollTop=0
}
function ensureRow(){
  if(!get('row-'+selected)){filter='全部';list()}
  const row=get('row-'+selected),box=get('sliders')
  const delta=row.getBoundingClientRect().top-box.getBoundingClientRect().top
  if(delta<0)box.scrollTop+=delta
  if(delta+row.offsetHeight>box.clientHeight)box.scrollTop+=delta+row.offsetHeight-box.clientHeight
}
const fmt=v=>(v>0?'+':'')+v.toFixed(1)
function paint(){
  if(!drag)leave()
  const linkedState={linked,side,selected,dissect:true,arrows:get('arrows').checked,handles:get('points').checked}
  svg.innerHTML=drawFace(p,linkedState)
  preview.innerHTML=drawFace(p,{roll:previewAngle()})
  get('tiltOption').hidden=!angle
  get('poseLabel').textContent=labels[current]||current
  const [name,latin,,desc]=channels[selected]
  get('name').textContent=name;get('latin').textContent=latin;get('desc').textContent=desc
  const v=vectors(p).find(a=>a.key===selected&&(a.side==='C'||a.side===side))
  get('dx').textContent=fmt(v.dx)
  get('dy').textContent=fmt(v.dy)
  $('.sideChoice').hidden=linked
  all('.sideChoice button').forEach(b=>pressed(b,b.dataset.side===side))
  all('#presets button').forEach(b=>pressed(b,b.dataset.preset===current))
  for(const row of rows){
    const k=row.dataset.k, n=+(p[side][k]*100).toFixed(1)
    row.classList.toggle('chosen',selected===k);row.classList.toggle('on',n>0)
    const range=row.querySelector('input[type=range]')
    if(+range.value!==n)range.value=n
    range.setAttribute('aria-valuetext',n+'%')
    range.style.setProperty('--v',n+'%')
    const num=row.querySelector('input[type=number]')
    if(num!==document.activeElement)num.value=n.toFixed(1)
  }
}
for(const id of ['arrows','points','tilt']) get(id).onchange=paint
function local(e,root=svg){
  const coordRoot=root===preview&&previewAngle()?preview.firstElementChild:root
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(coordRoot.getScreenCTM().inverse())
}
function closest(e){
  return e.target.closest('.pin')||nearestMuscle(svg,local(e,e.currentTarget))
}
function leave(){
  if(drag)return
  tip.hidden=true
  svg.classList.remove('near')
  svg.querySelector('.hovered')?.classList.remove('hovered')
}
function hover(e){
  if(drag||e.pointerType==='touch')return
  const hit=closest(e)
  if(!hit){leave();return}
  const k=hit.dataset.mus
  const s=['oo','press'].includes(k)?(local(e,e.currentTarget).x<0?'R':'L'):hit.dataset.side
  let shape=hit
  if(hit.classList.contains('pin')){
    shape=[...svg.querySelectorAll('.bundle')].find(el=>el.dataset.mus===k&&el.dataset.side===s)||hit
  }
  const old=svg.querySelector('.hovered')
  if(old!==shape){
    old?.classList.remove('hovered')
    shape.classList.add('hovered')
  }
  svg.classList.toggle('near', e.currentTarget===svg)
  tooltip(e,k,s)
}
preview.onpointermove=hover
preview.onpointerleave=leave
window.addEventListener('blur',leave)
window.addEventListener('scroll',leave,true)

const tip=get('tip')
function tooltip(e,k,s){
  const rect=$('.stage').getBoundingClientRect()
  tip.textContent=channels[k][0]
  if(drag)tip.textContent+='  '+(100*p[s][k]).toFixed(1)+'%'
  tip.hidden=false
  tip.style.left=clamp(e.clientX-rect.x+14,4,rect.width-tip.offsetWidth-6)+'px'
  tip.style.top=Math.max(0,e.clientY-rect.y-36)+'px'
}
svg.onpointerdown=e=>{
  const hit=closest(e)
  if(!hit||drag||e.button!==0)return
  cancelPendingRead()
  e.preventDefault()
  drag={before:snapshot(),start:local(e),id:e.pointerId,projected:0}
  selected=hit.dataset.mus;side=hit.dataset.side
  if (['oo','press'].includes(selected)&&!hit.classList.contains('pin'))side=drag.start.x<0?'R':'L'
  svg.setPointerCapture(e.pointerId)
  svg.classList.add('dragging');ensureRow();paint()
  tooltip(e,selected,side)
}
svg.onpointermove=e=>{
  if(!drag)return hover(e)
  if(e.pointerId!==drag.id)return
  const at=local(e),vx=at.x-drag.start.x,vy=at.y-drag.start.y
  if(Math.hypot(vx,vy)<.04)return
  drag.start=at
  const [,,,,,,out,dy]=channels[selected],dx=side==='R'?-out:out
  const len=Math.hypot(dx,dy)
  const gain=e.shiftKey ? 1/Math.max(180,len*8) : 1/Math.max(16,len)
  drag.projected+=gain*(vx*dx+vy*dy)/len
  set(p,selected,side,drag.before.p[side][selected]+drag.projected,linked,drag.before.p)
  current='自定义';paint();tooltip(e,selected,side)
}
svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  commit(drag.before);drag=null;svg.classList.remove('dragging');tip.hidden=true
  if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId)
}
svg.onpointerleave=leave
function report(msg,bad=false){
  get('notice').textContent=msg
  get('notice').classList.toggle('error',bad)
}
// Edits and photo processing share the workspace. An older asynchronous
// detection must never overwrite a more recent gesture or preset.
function cancelPendingRead(){
  if(!get('drop').disabled)return
  ticket++
  get('drop').disabled=get('neutralFile').disabled=false
  report('')
}
function thumbnail(){
  const surface=get('thumb'),c=surface.getContext('2d')
  if(!photo){surface.width=surface.height=1;return}
  surface.width=photo.image.width;surface.height=photo.image.height
  c.drawImage(photo.image,0,0)
  if(!get('mesh').checked)return
  c.fillStyle='#8dffe9'
  const r=Math.max(1,Math.min(surface.width,surface.height)/255)
  for (const pt of photo.data.landmarks){
    c.beginPath();c.arc(pt.x*surface.width,pt.y*surface.height,r,0,Math.PI*2);c.fill()
  }
}
get('mesh').onchange=thumbnail
function displayPhoto(){
  get('drop').hidden=!!photo;get('remove').hidden=!photo
  $('.loaded').hidden=!photo
  $('.calibrate').hidden=!photo||!!photo.drawing
  get('addNeutral').textContent=neutral?'已校准 · 更换放松照':'＋ 添加同人放松照校准（可选）'
  get('clearNeutral').hidden=!neutral
  thumbnail()
}
function fitPhoto(input,ref){
  const values=estimate(input.fitData,ref)
  const yaw=measure(input.fitData).yaw
  const raw=input.fitData.landmarks
  const roll=180/Math.PI*Math.atan2(raw[263].y-raw[33].y,raw[263].x-raw[33].x)
  photo={...input,values,angle:Math.abs(roll)<2.5?0:clamp(roll,-30,30)};neutral=ref
  displayPhoto()
  const info=Math.abs(yaw)>.42?'转头角度较大，建议使用正面照。':ref?'已使用放松照校准，换人请取消校准。':'已拟合，可用放松照进一步校准。'
  report((input.data.count>1?'已选取画面中的主要人脸。':'')+info)
  choose(values,'照片反推')
}
// Only the local preview imports this function. No listener or network connection
// is installed in the public page. Keep the usual undo, editing and export flow.
export function showExpression(values,reference=null){
  cancelPendingRead()
  neutral=null
  photo=reference?{...reference,values,angle:0}:null
  displayPhoto()
  choose(values,photo?'照片反推':'MCP 微调')
  report(photo?'MCP 已反推表情，可继续微调。':'MCP 已更新表情，可继续微调。')
}
async function read(file,reference=false){
  if(!file)return
  const request=++ticket
  report('正在本机识别面部动作…')
  get('drop').disabled=get('neutralFile').disabled=true
  let url
  try{
    if(!file.type.startsWith('image/')||file.type.includes('svg'))throw new Error('请选择 JPG、PNG 或 WebP 等照片。')
    const img=new Image();url=URL.createObjectURL(file);img.src=url
    try{await img.decode()}catch{throw new Error('无法解码照片，请换一张 JPG 或 PNG 图片。')}
    const image=document.createElement('canvas')
    const size=Math.max(img.naturalWidth,img.naturalHeight)
    const scale=Math.min(1,1920/size)
    image.width=Math.round(img.naturalWidth*scale);image.height=Math.round(img.naturalHeight*scale)
    const context=image.getContext('2d',{willReadFrequently:true})
    context.drawImage(img,0,0,image.width,image.height)
    if(ticket!==request)return
    const drawing=!reference&&fitAtlasBitmap(context.getImageData(0,0,image.width,image.height).data,image.width,image.height)
    if(drawing){
      photo={image,drawing:true,values:drawing.values,data:{landmarks:drawing.landmarks},angle:0}
      neutral=null
      displayPhoto()
      report('已按模拟脸轮廓拟合，可直接微调。')
      choose(photo.values,'照片反推')
    }else{
      // Keep the photographic detector's original input scale.
      if(size>1600){
        image.width=Math.round(img.naturalWidth*1600/size)
        image.height=Math.round(img.naturalHeight*1600/size)
        context.drawImage(img,0,0,image.width,image.height)
      }
      const {data,fitData}=await detectForFit(image)
      if(ticket!==request)return
      if(reference)fitPhoto(photo,fitData)
      else fitPhoto({image,data,fitData},neutral)
    }
    if(innerWidth<901)$('.bar').scrollIntoView({block:'start',behavior:'smooth'})
  }catch(error){
    if(ticket===request)report(error.message+(photo?' 已保留上次结果。':''),true)
  }finally{
    if(url)URL.revokeObjectURL(url)
    if(ticket===request)get('drop').disabled=get('neutralFile').disabled=false
  }
}
on('remove',()=>{cancelPendingRead();photo=neutral=null;displayPhoto();report('')})
on('addNeutral',()=>get('neutralFile').click())
get('neutralFile').onchange=e=>{read(e.target.files[0],true);e.target.value=''}
on('clearNeutral',()=>{cancelPendingRead();if(photo)fitPhoto(photo,null)})
on('recover',()=>{cancelPendingRead();if(photo)choose(photo.values,'照片反推')})
for(const id of ['pick','drop'])on(id,()=>get('file').click())
get('file').onchange=e=>{read(e.target.files[0]);e.target.value=''}
document.addEventListener('paste',e=>{const f=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));if(f)read(f)})
document.addEventListener('dragover',e=>{
  if(!e.dataTransfer.types.includes('Files'))return
  e.preventDefault();get('dragBanner').hidden=false
})
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)get('dragBanner').hidden=true})
document.addEventListener('drop',e=>{
  e.preventDefault();get('dragBanner').hidden=true
  if(e.dataTransfer.files.length)read(e.dataTransfer.files[0])
})
function toggleExpand(){
  const full=document.body.classList.toggle('expanded')
  const el=get('expand')
  el.innerHTML='<i>'+icon(full?'shrink':'expand')+'</i>'
  el.title=full?'退出展开':'展开画布';el.setAttribute('aria-label',el.title)
}
on('expand',toggleExpand)
on('help',()=>get('guide').showModal());on('close',()=>get('guide').close())
get('guide').onclick=e=>{
  const r=get('guide').getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)get('guide').close()
}
function toggleMenu(open){
  get('menu').hidden=!open
  get('export').setAttribute('aria-expanded',String(open))
}
on('export',()=>toggleMenu(get('menu').hidden))
document.addEventListener('click',e=>{if(!e.target.closest('.export'))toggleMenu(false)})
all('[data-save]').forEach(b=>b.onclick=async()=>{
  toggleMenu(false)
  try{await save(b.dataset.save,p,labels[current]||current,previewAngle());message('已生成导出文件')}
  catch(err){console.error(err);message('导出失败，请重试')}
})
document.onkeydown=e=>{
  if(get('guide').open)return
  if(e.key==='Escape'){
    toggleMenu(false)
    if(document.body.classList.contains('expanded'))toggleExpand()
  }
  if(e.target.type!=='number'&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();get(e.shiftKey?'redo':'undo').click()
  }
}
list();paint()
