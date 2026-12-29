import {orbit,mouth,jawX,jawDrop,lipSegment} from './geometry.js'
import {keys, channels, single, clamp} from './rig.js'
const path=(d,fill='none',stroke='none',w=1,attrs='')=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${attrs}/>`
const group=(s,a='')=>`<g ${a}>${s}</g>`
const circle=(x,y,r,c,attrs='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${attrs}/>`
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i+1)).join('')
const both=s=>s+group(s,'transform="scale(-1 1)"')
const sides=f=>group(f('R'),'transform="scale(-1 1)"')+f('L')
const tone=(a,b,t)=>'rgb('+a.map((v,i)=>Math.round(v*(1-t)+b[i]*t)).join(',')+')'
const line='#8b736b', ink='#383535', skinLine='#b8a49b'
const landmarks=['fi','fo','cs','oc','al','zm','da','jaw']
const glass='#2563eb'
function defs(id){
  const rad=(name,a,b,x='50%',y='40%',r='64%',end=1)=>`<radialGradient id="${id}${name}" cx="${x}" cy="${y}" r="${r}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}" stop-opacity="${end}"/></radialGradient>`
  return `<defs>${rad('skin','#fffaf4','#f0dcd0')+rad('iris','#907360','#383b3d','50%','68%')+rad('cheek','#f2ad9e','#fcdac7','50%','50%','50%',0)+rad('shadow','#b98b81','#e4c3b8','50%','50%','50%',0)}</defs>`
}
function skull(id,dissect,drop,p){
  const skin=dissect?'#fff3e7':`url(#${id}skin)`
  const ear=path('M103 154 C115 133 137 132 133 162 C131 178 125 189 121 207 C118 221 109 223 101 212Z',skin,skinLine,1.24)
   +path('M110 166 Q131 131 127 163 C125 175 115 180 117 194 Q116 203 111 203 M120 159 Q118 169 111 175','none','#bc9c90',1.25)
   +path('M109 176 Q124 173 113 187 L109 195','#e6c9be')
  const outline=side=>{
    const {puff,ma}=p[side]
    // A straight jaw edge cannot model cheek inflation. Blend a straight
    // cubic into a rounded one while keeping both halves joined at the chin.
    const jaw=92-drop*.15, j=249+drop*.46
    const mix=(a,b)=>a+puff*(b-a)
    const half=`M0 12 C56 11 100 39 109 89 Q114 112 109 143 C111 164 115 177 107 202 C${mix((214+jaw)/3,110)} ${mix((404+j)/3,222+drop*.2)} ${mix((107+2*jaw)/3,111)} ${mix((202+2*j)/3,246+drop*.35)} ${mix(jaw,90)} ${mix(j,264+drop*.46)} Q${mix(89,80)} ${mix(263,273)+drop*.54} 65 ${282+drop*.85} C44 ${298+drop} 31 ${312+drop} 19 ${314+drop} Q10 ${316+drop} 0 ${316+drop}`
    return half.replace(/(-?\d*\.?\d+) (\d*\.?\d+)/g,(_,x,y)=>{
      const radius=+x===0?0:+x+puff*9*Math.exp(-((y-205)**2)/2900)+ma*5*Math.exp(-((y-245)**2)/600)
      return ((side==='R'?-1:1)*radius+jawX(p)*clamp((y-180)/128))+' '+y
    })
  }
  const faceShape=outline('L')+' '+outline('R')
  const edge=`M98 75 Q111 105 102 145 Q93 180 102 192 Q93 232 80 254 L57 ${283+drop} Q88 ${263+drop*.6} 92 ${246+drop*.46} L107 200 C116 171 106 151 110 130 Q115 107 98 75`
  const inflated=`M98 75 Q111 105 102 145 Q93 180 102 192 Q107 218 104 236 Q101 262 60 ${286+drop} Q114 259 113 235 Q117 214 113 198 Q117 167 109 142 Q116 103 98 75`
  const tint=(shape,w)=>path(shape,'#d8b4a5','none',0,'opacity="'+(.24*w)+'"')
  return both(ear)+path(faceShape,skin,skinLine,1.23)+sides(side=>{
    const f=p[side].puff
    return (f<1?tint(edge,1-f):'')+(f>0?tint(inflated,f):'')
  })
}
// Deform each fibre path toward the expression landmarks. Cranial attachments stay stable.
function warp(d,base,opposite){
  return d.replace(/(-?\d*\.?\d+) (\d*\.?\d+)/g,(_,a,b)=>{
    let x=+a,y=+b, u=Math.abs(x)
    const v=x<0?opposite:base
    const mouthX=12*v.zm+14*v.ri-19*v.oo+1.5*v.da-8*v.funnel+4*v.dimple
    const mouthY=-19*v.zm+16*v.da+4*v.jaw-4*v.zn-3*v.al-3*v.dimple
    const shift=15*(base.shift-opposite.shift)*Math.exp(-.5*((y-249)/25)**2)
      +11*(base.jawSide-opposite.jawSide)*clamp((y-222)/93)
    const zone=(cx,cy,sx,sy)=>Math.exp(-.5*(((u-cx)/sx)**2+((y-cy)/sy)**2))
    const lip=zone(43,249,20,20),brow=zone(24,116,25,21)
    const dx=v.ma*5*zone(94,242,26,18)+9*v.puff*zone(104,205,23,40)+mouthX*lip-8*v.cs*brow+2*v.oc*zone(70,170,23,16)-4*v.na*zone(17,199,11,12)
    const dy=v.tail*13*zone(86,120,15,19)+mouthY*lip+v.jaw*24*clamp((y-248)/43)+v.part*14*zone(0,268,25,15)-v.me*zone(10,285,14,15)*8
     +brow*(9*v.cs-17*v.fi+8*v.bd)-9*v.arch*zone(49,109,18,22)+7*v.pr*zone(0,128,17,20)-17*v.fo*zone(70,116,24,20)
     -10*v.oc*zone(72,180,35,15)-8*v.al*zone(22,204,11,14)
     -(9*v.ls+5*v.zn)*zone(20,234,17,11)+10*v.dl*zone(22,269,17,14)
     +(y<148?5*v.pa-6*v.up:-6*v.pa-7*v.tight)*zone(50,147,25,10)
     +(10*v.fallLip-12*v.liftLip)*zone(0,249,18,20)
     +v.press*clamp((249-y)/12,-1,1)*zone(0,249,29,18)*6
    return (x+Math.sign(x)*dx*clamp(u/22)+shift).toFixed(2)+' '+(y+dy).toFixed(2)
  })
}
function anatomy(v,side,selected,opposite){
  function part(k,d,f){
    const amount=k==='pa'?Math.max(v.pa,v.tight):k==='fo'?Math.max(v.fo,v.arch):k==='cs'?Math.max(v.cs,v.bd):v[k]
    const selectedHere=k===selected
    const fill=tone([236,198,185],[221,76,61],amount)
    const border=tone([200,149,136],[175,58,46],amount)
    const fiber=tone([253,232,218],[255,164,137],amount)
    const wD=warp(d,v,opposite)
    return group(path(wD,fill,border,1)+path(warp(f,v,opposite),'none',fiber,.83,'pointer-events="none"')+
      (selectedHere?path(wD,'none','#ad5144',1.35,'pointer-events="none"'):''),
      `class="bundle" data-mus="${k}" data-side="${side}"`)
  }
  let m=''
  m+=part('ma','M77 175 Q92 171 109 164 Q112 207 90 255 Q80 266 66 270 Q76 230 77 175Z',arr(6,i=>'M'+(78+i*4)+' 176 Q'+(78+i*4)+' 212 '+(67+i*4)+' '+(267-i*2)))
  m+=part('fo','M44 33 Q74 41 90 74 Q96 94 84 125 L47 117 Q50 76 44 33Z',arr(6,i=>'M'+(45+i*6)+' '+(35+i*4+i*i*.39)+' Q'+(48+i*7)+' 83 '+(47+i*5)+' '+(116+i)));
  m+=part('fi','M5 38 Q23 31 44 33 Q54 75 47 117 Q31 117 13 128 Q2 96 5 38Z',arr(7,i=>'M'+(4+i*5)+' '+(38-i*.6)+' Q'+(2+i*6)+' 80 '+(12+i*4.2)+' '+(126-i)));
  m+=part('da','M39 248 Q62 258 80 267 Q65 284 46 293 Q49 271 39 248Z',arr(5,i=>'M43 253 Q'+(48+i*3)+' 266 '+(45+i*5.6)+' '+(293-i*4.1)));
  m+=part('dl','M9 259 Q19 251 31 253 Q34 267 49 290 L26 300 Q22 278 9 259Z',arr(4,i=>'M'+(10+i*4)+' 258 Q'+(21+i*3)+' 279 '+(25+i*4.5)+' '+(299-i*2)));
  m+=part('me','M3 268 Q11 264 16 268 Q26 282 17 300 Q9 307 1 299 Q0 282 3 268Z',arr(3,i=>'M'+(3+i*3)+' 270 Q'+(3+i*5)+' 286 '+(i*4.5)+' 300'));
  m+=part('ri','M40 247 Q73 234 97 229 L94 242 Q70 243 42 253Z','M47 248 L94 234 M48 250 L93 238');
  m+=part('ls','M29 170 L49 176 Q36 207 20 244 L12 240 Q27 200 29 170Z',arr(3,i=>'M'+(28+i*5)+' 175 Q'+(25+i*5)+' 208 '+(12+i*2)+' 238'));
  m+=part('zn','M59 176 Q69 176 73 185 Q47 209 28 244 L21 241 Q36 207 59 176Z',arr(3,i=>'M'+(58+i*4)+' 182 Q'+(38+i*3)+' 209 '+(21+i*2)+' 239'));
  m+=part('zm','M86 167 Q98 170 102 184 Q65 215 45 251 L35 246 Q63 198 86 167Z',arr(4,i=>'M'+(85+i*3)+' '+(169+i*3)+' Q'+(61+i*2)+' 208 '+(36+i*2)+' '+(244+i)));
  m+=part('al','M12 149 Q20 146 26 153 Q21 192 30 208 L20 218 L13 241 L7 238 Q16 208 12 149Z','M16 155 Q19 184 18 206 L10 234 M20 155 Q17 180 24 207');
  m+=part('oc','M12 151 C8 120 34 105 61 109 C92 111 109 131 102 154 C94 181 62 193 33 181 Q14 174 12 151Z',arr(5,i=>'M'+(12+i*2.3)+' 151 C'+(9+i*2)+' '+(118+i*4)+' 37 '+(105+i*3.6)+' 60 '+(109+i*3.4)+' C90 '+(111+i*4)+' '+(110-i*3)+' 132 '+(102-i*3)+' 152 C'+(94-i*3)+' '+(182-i*4)+' 62 '+(193-i*4)+' '+(33+i*2)+' '+(181-i*3)+' Q'+(15+i*2)+' 168 '+(12+i*2.3)+' 151Z'));
  m+=part('pa','M21 150 C26 120 75 119 88 145 Q87 165 55 169 Q27 168 21 150Z','M24 146 Q51 115 85 143 M24 151 Q54 180 86 147 M24 145 Q58 123 84 146');
  m+=part('cs','M6 127 Q10 106 43 103 Q51 104 57 110 Q31 115 11 131Z','M10 122 Q27 106 46 106 M11 125 Q29 111 48 108');
  m+=part('na','M0 175 Q18 176 26 200 L21 209 Q12 193 0 191','M1 180 Q17 183 23 202 M0 185 Q9 185 20 200')
  if(side==='R')return m
  m+=part('pr','M-9 154 L-6 128 L-13 113 Q0 108 13 113 L6 128 L9 154 Q0 162 -9 154Z','M-7 114 L-4 151 M0 114 L0 155 M7 114 L4 151');
  m+=part(v.press>v.oo?'press':'oo','M-46 249 Q-32 227 -12 230 Q0 234 12 230 Q32 227 46 249 Q35 270 10 272 Q0 270 -10 272 Q-35 270 -46 249Z','M-39 247 Q-25 230 -10 235 Q0 238 10 235 Q25 230 39 247 M-39 252 Q0 285 39 252 M-40 249 Q0 278 40 249');
  return m
}

function eyes(id,side,v,dissect){
  const {oc,pa,fi,fo,cs,up,pr,al}=v
  const short=id+side
  const y=149-3*oc, slope=146-3*oc
  const {inner,outer,top,bottom,a,b,t,left,irisX,irisY}=orbit(v)
  const upper=`M24 ${inner} C39 ${top+1} 63 ${top-1} 79 ${outer}`
  const shape=upper+` C63 ${bottom-1} 39 ${bottom+1} 24 ${inner}Z`
  const eyebrow=`M${left} ${a} C${left+14} ${a-2} 48 ${b-6-7*v.arch} 65 ${b-1} Q80 ${b+3} 90 ${t} Q74 ${b+3} 58 ${b+6} C46 ${b+6-7*v.arch} ${left+13} ${a+8} ${left+3} ${a+8} Q${left-2} ${a+6} ${left} ${a}Z`
  let s=''
  if(!dissect){
    s+=`<ellipse cx="54" cy="140" rx="45" ry="23" fill="url(#${id}shadow)" opacity=".34"/>
      <ellipse cx="65" cy="${190-9*oc}" rx="41" ry="31" fill="url(#${id}cheek)" opacity="${.13+.24*v.zm+.08*oc}"/>`
    s+=path(eyebrow,'#353338')+
       path(`M12 147 Q9 169 17 189 L21 198 Q13 197 9 182 Q6 174 12 147`,'#e8d1c4')+
       path(`M30 ${y-6} Q51 ${top-10} 78 ${slope-6}`,'none','#b79688',.95)+
       path(`M29 ${y+7} Q52 ${bottom+9} 75 ${slope+5}`,'none','#ceb0a1',1)
    s+=group(path(`M8 ${a-17} Q4 ${a-9} 7 ${a-1} M0 141 Q5 139 11 141`,'none','#b6897a',1.2),`opacity="${Math.max(cs*.8,pr)}"`)
    s+=group(path(`M2 ${a-14} Q27 ${a-17} 44 ${a-11}`,'none','#c69e8c',1.05),`opacity="${fi*.8}"`)
    s+=group(path(`M83 ${slope} L93 ${slope-3} M82 ${slope+4} L90 ${slope+8} M79 ${slope+8} Q66 ${slope+20} 47 ${slope+18}`,'none','#bf8f7e',1.12),`opacity="${oc*.8}"`)
    s+=group(path(`M24 ${208-al*10} Q${51+9*v.zm} ${214-4*al} ${51+12*v.zm} ${255-14*v.zm}`,'none','#bf8f7e',1.15),`opacity="${clamp(.45*v.zm+.36*v.ls+.53*al)}"`)
  }
  s+=`<defs><clipPath id="${short}eye">${path(shape,'white')}</clipPath></defs>`
  if(bottom-top>1.5){
    s+=path(shape,'#fffdfa')+
      group(circle(irisX,irisY,10.3,`url(#${id}iris)`)+circle(irisX,irisY,5.4,'#1d2126')+circle(irisX-3,irisY-4,2.55,'#fff')+circle(irisX+4,irisY+2,1,'#fff'),`clip-path="url(#${short}eye)"`)+path(shape,'none','#927468',1)
  }
  return s+path(upper,'none',ink,2.05)
}
function nose(v){
  const y=204-10*v.al,x=25-5*v.na
  return path(`M${x-5} ${y-11} C${x+2} ${y-6} ${x+6} ${y+7} ${x-7} ${y+9} Q8 ${y+10} 4 218 L0 218`,'none',line,1.15)
    +path(`M5 215 Q${x-11} ${y+1} ${x-5} ${y+8} Q${x-11} ${y+5} 9 216Z`,'#745850')
    +path(`M4 221 L7 ${234-6*v.ls}`,'none','#c19d8e',1.1)
    +group(path('M16 182 Q20 176 25 177 M19 186 L28 182','none',line,1.03),`opacity="${.77*v.al}"`)
}
function lips(p,id){
  const geom=mouth(p)
  const {b,low,open,teeth,shift}=geom
  const seg=(s,mode)=>{
    const [mid,x1,y1,x2,y2,end,y]=lipSegment(geom,s,mode)
    return {mid:'0 '+mid,c:`${x1*end} ${y1} ${x2*end} ${y2}`,back:`${x2*end} ${y2} ${x1*end} ${y1}`,corner:`${end} ${y}`}
  }
  function span(upper,lower){
    const r=seg('R',upper),l=seg('L',upper)
    const top=`M${r.corner} C${r.back} ${r.mid} C${l.c} ${l.corner}`
    if (!lower)return top
    const d=seg('L',lower),e=seg('R',lower)
    return top+` L${d.corner} C${d.back} ${d.mid} C${e.c} ${e.corner} Z`
  }
  const tone=id==='atlas'?'#ce887b':'#cc827b'
  let s=path(span('outerU','outerD'),'#ecafa4','#935e55',1.04)+path(span('outerU','innerU'),tone)
  if(open>.05){
    const aperture=span('innerU','innerD')
    s+=path(aperture,'#563237')+`<defs><clipPath id="${id}-lip-gap">${path(aperture,'white')}</clipPath></defs>`
    let inside=teeth>.2?path(span('innerU','teeth'),'#fffefa','#d1aba2',.48):''
    if (open>12)inside+=path(`M-16 ${b-3} Q0 ${b-10} 16 ${b-3} Q0 ${b+1} -16 ${b-3}`,'#c97876')
    s+=group(inside,`clip-path="url(#${id}-lip-gap)"`)
  }
  for(const side of ['L','R']){
    const {w,y}=geom[side],d=Math.sign(w)
    if(p[side].dimple>.02)s+=path(`M${w+5*d} ${y-6} q${5*d} 6 0 11`,'none','#b88875',1.3,`opacity="${p[side].dimple}"`)
  }
  s+=path(span('innerU'),'none','#633939',1.35)
  s+=path(`M-16 ${low+7} Q0 ${low+12} 16 ${low+7}`,'none','#baa091',1.1)
  return group(s,'transform="translate('+shift+' 0)"')
}

function controlMarks(p,o){
  let arrows='',dots=''
  for (let k of keys){
    const [,,,,x,y,dx,dy]=channels[k]
    for (const side of single(k)?['L']:['R','L']){
      const sign=side==='R'?-1:1
      const w=p[side][k],u=sign*(x+w*dx),v=y+w*dy
      const sel=o.selected===k&&(o.linked||o.side===side||single(k))
      const visible=o.handles&&(landmarks.includes(k)||sel)
      if(o.arrows&&(!k.startsWith('gaze')||sel)&&(!['rollU','rollD','show','seal','part','fallLip','liftLip','tight','oval','gazeUp','gazeDown'].includes(k)||sel)&&(w>.27||(landmarks.includes(k)&&w>.13)||(sel&&w>.02))){
        const len=Math.hypot(dx,dy),tx=sign*dx/len,ty=dy/len
        const d=visible?6:0
        const size=visible?10+13*w:Math.max(7,len*w)
        const x0=visible?u+d*tx:sign*x,y0=visible?v+d*ty:y
        const x1=x0+size*tx,y1=y0+size*ty
        const a=`M${x0} ${y0} L${x1} ${y1} l${-5*tx-4*ty} ${-5*ty+4*tx} M${x1} ${y1} l${-5*tx+4*ty} ${-5*ty-4*tx}`
        arrows+=path(a,'none','white',4)+path(a,'none','#165cdb',2.15)
      }
      if(visible){
        dots+=group((sel?circle(u,v,9,'#2265f9','opacity=".18"'):'')+
         circle(u,v,5,'white','stroke="#2865eb" stroke-width="1.55"')+
         circle(u,v,sel?3.2:1.8,glass)+circle(u,v,8,'transparent'),
        `class="pin" data-mus="${k}" data-side="${side}"`)
      }
    }
  }
  return group(arrows,'pointer-events="none"')+dots
}
export function drawFace(p,o={}){
  const {dissect,id=dissect?'atlas':'model',selected}=o
  let s=defs(id)+skull(id,dissect,jawDrop(p),p)
  if(dissect)s+=sides(side=>anatomy(p[side],side,selected,p[side==='R'?'L':'R']))
  s+=group(sides(side=>eyes(id,side,p[side],dissect)+nose(p[side]))+lips(p,id),'pointer-events="none"')
  if(dissect)s+=controlMarks(p,o)
  return !dissect&&o.roll?group(s,'transform="rotate('+o.roll+' 0 170)"'):s
}
