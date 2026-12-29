import {keys, pose, clamp, single} from './rig.js'
import {projection, mouth, maxLipSeparation} from './geometry.js'

const eyesIndex={
  R:{out:33,inside:133,top:[159,160,158],bottom:[145,144,153],iris:468,brow:[107,55,66,65,63,53],ala:98,corner:61,lip:[81,80,178,88]},
  L:{out:263,inside:362,top:[386,385,387],bottom:[374,380,373],iris:473,brow:[336,285,296,295,293,283],ala:327,corner:291,lip:[311,310,402,318]}
}
const halves=['R','L']
const mix=(a,b,w)=>a+w*(b-a)
const baseShape=projection(pose())
const controls=keys.flatMap(k=>single(k)?[[k,'L']]:halves.map(s=>[k,s]))

// The caller provides image coordinates with x,y,z in units of image width.
// Remove translation, scale and in-plane roll. Compensate depth for yaw
// with a bounded orthographic correction. Downweight inferred far-side features.
export function measure({landmarks:q}){
  const left=q[33],right=q[263],dx=right.x-left.x,dy=right.y-left.y
  const span=Math.hypot(dx,dy)
  if(!(span>1e-4))throw Error('眼部关键点不完整，请换用清晰正面照片。')
  const yaw=clamp(((right.z||0)-(left.z||0))/span,-1.2,1.2)
  const depthFactor=Math.sqrt(1+yaw*yaw)
  const pts=q.map(point=>{
    const X=point.x-(left.x+right.x)/2,Y=point.y-(left.y+right.y)/2
    const Z=(point.z||0)-((left.z||0)+(right.z||0))/2
    return [158*((X*dx+Y*dy)/span+yaw*Z)/(span*depthFactor**2),
      158*(Y*dx-X*dy)/(span*span*depthFactor)]
  })
  const x=i=>pts[i][0], y=i=>pts[i][1]
  const mean=(i,j)=>(y(i)+y(j))*.5
  const lip=mean(13,14),gap=Math.max(0,y(14)-y(13))
  const f={width:x(291)-x(61),shift:(x(61)+x(291))/2,chin:y(152),chinX:x(152),
    lip,top:y(0),bottom:y(17),gap,nose:y(2),yaw}
  for(const s of halves){
    const {inside,out,top,bottom,brow,lip:edge,corner,iris,ala}=eyesIndex[s]
    const sign=s==='R'?-1:1
    const at=t=>.7*y(t[0])+.15*(y(t[1])+y(t[2]))
    const size=Math.max(9,Math.abs(x(out)-x(inside)))
    const set=(k,v)=>{f[s+k]=v}
    set('eye',Math.max(0,at(bottom)-at(top)))
    set('lid',at(top)-mean(out,inside)); set('eyeWidth',size)
    set('irisX',sign*(x(iris)-(x(out)+x(inside))*.5)*55/size)
    set('irisY',(y(iris)-mean(out,inside))*55/size)
    set('tail',s==='R'?mean(70,46):mean(300,276))
    set('browI',mean(brow[0],brow[1]));set('browM',mean(brow[2],brow[3]));set('browO',mean(brow[4],brow[5]))
    set('corner',y(corner)); set('cornerX',x(corner))
    set('rim',mean(edge[0],edge[1]));set('lower',mean(edge[2],edge[3]))
    set('ala',y(ala))
  }
  return f
}

// Soft suppression near zero, with no hard dead zone for subtle movements.
function priorFromScores(data,zero){
  const p=pose()
  const score=(key,noise=.05,gain=1)=>{
    const v=clamp((data.scores[key]||0)-(zero?.scores[key]||0))
    return clamp(gain*v*v/Math.sqrt(v*v+noise*noise))
  }
  const jaw=score('jawOpen',.05,1.25)
  const seal=score('mouthClose',.07,1.15)
  for(const s of halves){
    const f=(k,n,g)=>score(k+(s==='R'?'Right':'Left'),n,g)
    const zm=f('mouthSmile',.16,1.01),squint=f('eyeSquint',.46,.58)
    const al=f('noseSneer',.05,1.3)
    Object.assign(p[s],{
      zm,oc:clamp(f('cheekSquint')+.36*zm+.3*squint),pa:f('eyeBlink',.21,1.12),tight:squint,
      cs:f('browDown',.08,1.03),bd:.4*f('browDown'),fi:score('browInnerUp',.07,1.2),
      fo:f('browOuterUp',.12,1.22),up:f('eyeWide',.07,1.26),
      gazeUp:f('eyeLookUp',.18),gazeDown:f('eyeLookDown',.18),
      gazeIn:f('eyeLookIn',.12),gazeOut:f('eyeLookOut',.12),
      da:f('mouthFrown',.06,1.22),jaw,seal,oo:score('mouthPucker',.09,1.35),al,na:al*.38,
      funnel:score('mouthFunnel'),dimple:f('mouthDimple'),rollU:score('mouthRollUpper'),rollD:score('mouthRollLower'),
      jawSide:f('jaw'),shift:f('mouth',.05,1.4),ls:f('mouthUpperUp'),zn:.21*zm+.29*f('mouthUpperUp'),
      puff:score('cheekPuff',.06,1.35),ri:f('mouthStretch',.13),
      dl:f('mouthLowerDown',.08,1.25)*(1-.6*jaw),press:f('mouthPress'),
      me:clamp(.68*score('mouthShrugLower',.15)+.26*f('mouthFrown')),liftLip:.4*score('mouthShrugUpper')
    })
  }
  p.R.pr=p.L.pr=(p.R.cs+p.L.cs)*.23
  p.R.show=p.L.show=clamp(data.teeth??(.28+.35*(p.R.zm+p.L.zm)))
  return p
}
function constraints(f,z,guess){
  const g=projection(guess), observations=[]
  const before=k=>z?baseShape[k]+f[k]-z[k]:null
  const confidence=1/(1+2.8*f.yaw**2)
  function target(k,t,weight,blend=.9){
    const m=before(k)??t
    if(!Number.isFinite(m))return
    observations.push([k,mix(g[k],m,(z?1:blend)*confidence),weight])
  }
  // The single-image template has unknown proportions. Preserve the local shape
  // (mouth aspect, aperture, slope) and regularize absolute positions toward the rig.
  const width=clamp(84+.93*(f.width-158*.67),44,130)
  const shift=clamp(f.shift,-19,19)
  const gap=clamp(f.gap*width/Math.max(28,f.width),0,64)
  const lip=250+clamp(f.lip-.62*(f.chin-19*guess.L.jaw),-11,13)
  // A compressed eyelid can look like an open slit to a landmark detector.
  // Gate the eyelid and brow correction on the measured eye aspect ratio.
  const close=clamp((.21-(f.Reye/f.ReyeWidth+f.Leye/f.LeyeWidth)*.5)/.11)
  target('width',width,2.2,.93);target('shift',shift,2,.89)
  target('lip',lip,2.25,.76)
  target('top',lip-gap*.5-clamp((f.lip-.5*f.gap-f.top)*.58,2,11),.55,.58)
  target('bottom',lip+gap*.5+clamp((f.bottom-f.lip-.5*f.gap)*.56,3,14),.55,.58)
  target('chinX',clamp(f.chinX-f.shift*.14,-11,11),.7,.60)
  target('chin',g.chin,.97)
  const targetGap=z?clamp(f.gap-z.gap,0,64):gap
  observations.push(['gap',targetGap<.48?0:targetGap,4])
  for (const s of halves){
    const c=k=>f[s+k], put=(key,val,w,trust)=>target(s+key,val,w,trust)
    const sign=s==='R'?-1:1, sideWeight=1-clamp(f.yaw*sign,0,.65)
    const w=clamp(55/c('eyeWidth'),.78,1.35)
    const narrow=clamp((c('eye')/c('eyeWidth')-.107)/.112)
    const aperture=clamp(c('eye')*w,0,29)*narrow*narrow*(3-2*narrow)
    put('eye',aperture,2.4*sideWeight,narrow<.5?1:.95)
    put('lid',148.5+c('lid')*w,.58,.7)
    const slope=c('tail')-c('browI')
    put('tail',124+clamp(slope-4,-10,14),.82,.72)
    put('browI',146+c('browI')-clamp(slope-5,0,12)*(.62+.47*close),1.24,.60+.27*close)
    put('browM',147+c('browM'),.86,.49)
    put('browO',146+c('browO')+.22*clamp(slope-5,0,12),1.24,.57)
    put('irisX',51+clamp(c('irisX'),-9,9),1.05,.68)
    put('irisY',146+clamp(c('irisY')+2,-6,6),1.05,.66)
    // Separate the turn of the lip seam from the height of its midpoint.
    // On stretched, narrow mouths the curved edge carries extra information.
    const edgeTurn=c('corner')-.5*(c('rim')+c('lower'))
    const pull=clamp((guess[s].ri+.22*close)*1.6)
    const corner=lip+clamp((c('corner')-f.lip)*.88+pull*clamp(edgeTurn,-6,6),-26,19)
    put('corner',corner,2.35*sideWeight,.91)
    put('cornerX',shift+sign*width/2,1.1*sideWeight,.89)
    put('rim',lip-gap*.5+(c('rim')-f.lip+f.gap*.5)*.8,.7,.85)
    put('lower',lip+gap*.5+(c('lower')-f.lip-f.gap*.5)*.8,.7,.85)
    put('ala',204+clamp(c('ala')-.42*(f.chin-19*guess.L.jaw),-9,4),.82,.42)
  }
  return observations
}

// Bounded damped least squares. Finite differences use the exact geometry model,
// so multiple muscle routes can contribute to the same landmark residual.
export function solve(prior,obs,project=projection,active=controls){
  const p={R:{...prior.R},L:{...prior.L}}
  const params=active.map(([key,side])=>({key,side,x:prior[side][key],lambda:
    ['gazeIn','gazeOut','gazeUp','gazeDown','part','seal','shift','liftLip','fallLip'].includes(key)?3:
    ['zm','da','oo','ri','jaw','pa','oc','press','tight'].includes(key)?7:11}))
  const update=(i,x)=>{
    const {key,side}=params[i]
    p[side][key]=x
    if(single(key))p.R[key]=x
  }
  const n=params.length,start=params.map(a=>a.x)
  const apply=x=>x.forEach((v,i)=>update(i,v))
  function residual(){
    const f=project(p)
    return obs.map(([k,y,w])=>(f[k]-y)*w)
  }
  function loss(x){
    apply(x)
    let val=residual().reduce((a,b)=>a+b*b,0)
    for(let i=0;i<n;i++)val+=params[i].lambda*(x[i]-start[i])**2
    return val
  }
  let x=start.slice(),best=loss(x)
  for(let step=0;step<9;step++){
    const r=residual(),J=[],diag=[]
    for(let i=0;i<n;i++){
      const h=x[i]>.997?-.002:.002
      update(i,x[i]+h)
      const col=residual().map((v,j)=>(v-r[j])/h)
      update(i,x[i])
      J.push(col);diag.push(col.reduce((a,b)=>a+b*b,0)+params[i].lambda+1.6)
    }
    const d=Array(n).fill(0)
    // Projected coordinate descent on the local linearization.
    for(let sweep=0;sweep<20;sweep++){
      for(let t=0;t<n;t++){
        const i=sweep%2?n-1-t:t,col=J[i]
        let grad=params[i].lambda*(x[i]+d[i]-start[i])+1.6*d[i]
        for(let j=0;j<r.length;j++)grad+=col[j]*r[j]
        const inc=clamp(x[i]+d[i]-grad/diag[i])-x[i]-d[i]
        if(Math.abs(inc)<1e-8)continue
        d[i]+=inc
        for(let j=0;j<r.length;j++)r[j]+=col[j]*inc
      }
    }
    let changed=false
    for(const a of [1,.5,.25,.125]){
      const candidate=x.map((v,i)=>clamp(v+a*d[i])), score=loss(candidate)
      if(score<best-1e-6){best=score;x=candidate;changed=true;break}
    }
    if(!changed)break
  }
  apply(x)
  for(const s of halves)for(const [k,l] of [['gazeIn','gazeOut'],['gazeUp','gazeDown']]){
    const cancel=Math.min(p[s][k],p[s][l]);p[s][k]-=cancel;p[s][l]-=cancel
  }
  const rise=12*p.L.liftLip-10*p.L.fallLip
  p.L.liftLip=p.R.liftLip=Math.max(0,rise/12)
  p.L.fallLip=p.R.fallLip=Math.max(0,-rise/10)
  for(const k of ['shift','jawSide']){
    const cancel=Math.min(p.L[k],p.R[k]);p.L[k]-=cancel;p.R[k]-=cancel
  }
  // A hard lip contact constraint prevents phantom teeth in closed-mouth smiles.
  if(obs.find(row=>row[0]==='gap')[1]===0){
    p.L.seal=p.R.seal=clamp(mouth(p).raw/maxLipSeparation)
    p.L.show=p.R.show=0
  }
  return p
}
export function estimate(data,neutral=null){
  const f=measure(data),z=neutral?measure(neutral):null
  const initial=priorFromScores(data,neutral)
  if(z&&Math.abs(f.gap-z.gap)<.4)initial.L.show=initial.R.show=0
  const aspect=(f.gap-(z?.gap||0))/Math.max(24,f.width)
  initial.L.oval=initial.R.oval=clamp((aspect-.28)/.60)
  // A high mouthClose prior can put the initial gap on a flat part of the
  // contact constraint. Start at the release point when the photo is open.
  if(f.gap-(z?.gap||0)>.48){
    initial.L.seal=initial.R.seal=Math.min(initial.L.seal,mouth(initial).raw/maxLipSeparation)
  }
  for(const s of halves){
    const ratio=f[s+'eye']/f[s+'eyeWidth']
    const baseline=z?Math.min(.19,z[s+'eye']/z[s+'eyeWidth']):.19
    const blink=clamp((baseline-ratio)/.085)
    initial[s].pa=Math.max(initial[s].pa,blink)
    if(ratio<.16)initial[s].oc=clamp(initial[s].oc+.22*blink)
  }
  return solve(initial,constraints(f,z,initial))
}
