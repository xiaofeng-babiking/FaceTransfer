import {clamp} from './rig.js'

// This module is shared by the SVG renderer and the inverse solver. All coordinates
// use the same neutral template, x right, y down, with the outer canthi 158 apart.
export function orbit(v){
  const {oc,pa,fi,fo,cs,up,pr,bd,arch,tight}=v
  const inner=151-1.8*oc, outer=146-3*oc
  const a=115-24*fi+11*cs+3*pr+11*bd-2*v.zm
  const b=112-17*fo-2*fi+1.5*cs-8*arch
  const t=124-13*fo+5*fi-5*cs+13*v.tail
  const left=16-6*cs
  const irisX=51+10*(v.gazeOut-v.gazeIn),irisY=146+7*(v.gazeDown-v.gazeUp)
  // Shared x coordinates ensure that the two cubic arcs cannot cross even
  // when squint, cheek raise and blink are all at maximum.
  const baseline=(outer+inner)/2, shut=baseline+2-7*oc-3*tight
  const upper=baseline-12.5-12*up+3.8*oc
  const lower=baseline+13.1-11*oc-9*tight
  const mid=(upper+lower)*.5
  const half=Math.max(.08,(lower-upper)*.5)*(1-pa)
  const center=mid*(1-pa)+shut*pa
  const top=center-half,bottom=center+half
  return {a,b,t,left,inner,outer,top,bottom,irisX,irisY}
}
export function jawDrop(p){return 24*p.L.jaw-3.6*(p.L.me+p.R.me)}
export function jawX(p){return 11*(p.L.jawSide-p.R.jawSide)}
export const maxLipSeparation=34+32+5+3+2+6
export function mouth(p){
  const avg=k=>(p.L[k]+p.R[k])*.5
  const {jaw,seal,part,show,liftLip,fallLip}=p.L
  const press=avg('press'),round=avg('funnel')
  const raw=34*jaw+32*part+5*avg('dl')+3*avg('ls')+2*avg('al')+6*round
  const open=clamp(raw-maxLipSeparation*seal,0,64)
  const shift=15*(p.L.shift-p.R.shift)+jawX(p)*.25
  const center=250-avg('me')*5-avg('zm')*2-avg('ls')*4-avg('al')*2-12*liftLip+10*fallLip
  const a=center-(.24+.06*p.L.oval)*open, b=a+open
  const u=a-Math.max(1.1,7+3*avg('oo')+round-press*4-avg('rollU')*5)
  const low=b+Math.max(1.1,10+2*avg('oo')+round-press*6-avg('rollD')*8)
  const teeth=Math.min(open*.91,10)*show
  const oval=p.L.oval*clamp(open/18)
  const half=(s)=>{
    const v=p[s],sign=s==='L'?1:-1
    const w=clamp(42+12*v.zm+14*v.ri-19*v.oo-8*v.funnel+1.5*v.da-2*v.press+4*v.dimple,18,67)*sign
    const y=250-19*v.zm+16*v.da+4*jaw-4*v.zn-v.al*3-3*v.dimple
    const lift=clamp((avg('ls')-v.ls)*13+(avg('al')-v.al)*7+(press-v.press)*2,-9,9)
    const down=lift+clamp((v.dl-avg('dl'))*12-(v.me-avg('me'))*7-lift,-open*.78,open*.78)
    const thickU=Math.max(1.2,8+v.oo*2-5*v.rollU-4*v.press)
    const thickD=Math.max(1.2,10+v.oo*3-8*v.rollD-6*v.press)
    const pullU=.42*oval*(y-a-lift),pullD=.42*oval*(y-b-down)
    return {y,w,lift,down,thickU,thickD,pullU,pullD}
  }
  return {a,b,u,low,open,raw,teeth,shift,round,oval,R:half('R'),L:half('L')}
}
// Signed distance from eye line to observable contours. Half-curve samples
// are cubic Bezier values at t=.5, not muscle weights.
export function projection(p){
  const m=mouth(p)
  const out={lip:(m.a+m.b)/2,gap:m.open,top:m.u,bottom:m.low,shift:m.shift,
    width:m.L.w-m.R.w,chin:316+jawDrop(p),chinX:jawX(p),teeth:m.teeth}
  for(const s of ['R','L']){
    const v=p[s],e=orbit(v),h=m[s]
    out[s+'eye']=.75*(e.bottom-e.top)
    out[s+'lid']=.125*(e.inner+e.outer)+.75*e.top
    out[s+'browI']=e.a+3.6
    out[s+'tail']=e.t
    out[s+'browO']=e.b+2
    out[s+'browM']=.28*e.a+.72*e.b+2-4*v.arch
    out[s+'irisX']=e.irisX
    out[s+'irisY']=e.irisY
    out[s+'corner']=h.y
    out[s+'cornerX']=h.w+m.shift
    out[s+'rim']=.875*m.a+.75*h.lift+.375*h.pullU+.125*h.y
    out[s+'lower']=.875*m.b+.75*h.down+.375*h.pullD+.125*h.y
    out[s+'ala']=204-10*v.al
  }
  return out
}

// Horizontal coordinates of the two handles are fractions of the half-width.
export function lipSegment(geom,s,mode){
  const {a,b,u,low,teeth,round,oval}=geom
  const {w,y,lift,down,thickU,thickD,pullU,pullD}=geom[s]
  const factor=.65+.16*round+(1-.65-.16*round)*oval
  const points={
    outerU:[u,.28+.26*oval,a-thickU-4+lift+4*oval,.40+.60*oval,a-thickU+lift+pullU],
    innerU:[a,.33+.21*oval,a+lift,factor,a+lift+pullU],
    innerD:[b,.33+.21*oval,b+down,factor,b+down+pullD],
    outerD:[low,.47+.07*oval,b+thickD+down,.73+.27*oval,b+thickD-2+down+pullD],
    teeth:[a+teeth,.36,a+teeth+lift,.74,a+teeth*.88+lift]
  }[mode]
  const end=mode.startsWith('outer')?w:w*(1-.185*oval)
  return [...points,end,y]
}
