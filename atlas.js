import {clamp, pose, single} from './rig.js'
import {mouth, orbit, jawDrop, lipSegment, maxLipSeparation} from './geometry.js'
import {fitAtlasEyes} from './atlas-eyes.js'
import {solve} from './inverse.js'

// Locate an upright FaceTransfer portrait by its pigments and *fixed* ear/forehead
// outline. No metadata, filenames, pose library or saved controls are required.
// Reject photographs and unsupported crops before fitting the vector model.
export function atlasSampler(data,width,height){
  if(width<248||height<285)return null
  let left=width,right=-1,top=height,bottom=0,edges=0,brows=0,vermilion=0
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<230)continue
    const r=data[i],g=data[i+1],b=data[i+2]
    if(Math.abs(r-184)<14&&Math.abs(g-164)<14&&Math.abs(b-155)<14){
      const x=(i/4)%width, y=Math.floor(i/(4*width))
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y);edges++
    }
    if(Math.abs(r-53)<4&&Math.abs(g-51)<4&&Math.abs(b-56)<4)brows++
    if(Math.abs(r-204)<7&&Math.abs(g-130)<7&&Math.abs(b-123)<7)vermilion++
  }
  // Horizontal extent includes the outer half of the ear outline stroke.
  const cx=(left+right+1)*.5,ppu=(right-left+1)/268.2,cy=top-11.5*ppu
  const h=(bottom-top)/ppu
  if(ppu<.8||h<288||h>338||edges<380*ppu*ppu||brows<105*ppu*ppu||vermilion<20*ppu*ppu)return null
  const sample=(x,y)=>{
    const px=clamp(cx+ppu*x-.5,0,width-1.001),py=clamp(cy+ppu*y-.5,0,height-1.001)
    const ix=Math.floor(px),iy=Math.floor(py),dx=px-ix,dy=py-iy
    const i=4*(iy*width+ix),j=i+4*width
    const channel=k=>(1-dy)*((1-dx)*data[i+k]+dx*data[i+k+4])+dy*((1-dx)*data[j+k]+dx*data[j+k+4])
    return [channel(0),channel(1),channel(2)]
  }
  // Check the nasal bridge, temples and forehead. Fail closed on other
  // illustrations with a similar palette, composites and tilted head shots.
  let matches=0
  for(const [x,y] of [[0,58],[-78,78],[78,78],[-110,105],[110,105],[0,189]]){
    const [r,g,b]=sample(x,y)
    if(r>=218&&g>=188&&g<=248&&b<243&&r>g&&g>b)matches++
  }
  if(matches<5||Math.min(...[217.5,218,218.5].map(y=>sample(0,y)[1]))>190)return null
  sample.ppu=ppu
  sample.normalized=(x,y)=>({x:(cx+x*ppu)/width,y:(cy+y*ppu)/height})
  return sample
}

// Return the positions of lip boundaries in a vertical image slice. Ink and
// diffuse shading are separated by hue as the skin can be darker than the lips.
function lipSlice(sample,x){
  const dy=clamp(.72/sample.ppu,.13,.36)
  let top=Infinity,low=-Infinity,a=Infinity,b=-Infinity,white=-Infinity
  for(let y=218;y<319;y+=dy){
    const [r,g,bl]=sample(x,y)
    if((r-g>41&&g-bl<14&&g<175&&r<213)||(r<136&&g<85&&bl<87)||(r-g>48&&g-bl<13&&g<188&&r>223)){
      top=Math.min(top,y);low=y
    }
    if(r<133&&g<79&&bl<83)a=Math.min(a,y)
    if(y>a&&b===-Infinity&&g>244&&bl>235&&y-a<12)white=y
    if(y>a&&r>222&&g>151&&g<190&&r-g>46&&g-bl<18&&b===-Infinity)b=y
  }
  if(!Number.isFinite(top))return null
  // Find half-coverage locations within an antialiased pixel. The inner
  // seam is centred on the boundary, the lower lip is painted underneath.
  function edge(y,step,channel,threshold){
    let value=sample(x,y)[channel]-threshold
    for(let i=0;i<8;i++){
      const next=sample(x,y+step)[channel]-threshold
      if(next*value<=0)return y+step*value/(value-next||1)
      value=next;y+=step
    }
    return null
  }
  top=(edge(top,-.12,1,162)??(top-dy/2))+.52
  low=(edge(low,.12,1,162)??(low-dy/2))-.52
  if(Number.isFinite(a))a=(edge(a,-.12,0,151.5)??(a-dy/2))+.675
  if(!Number.isFinite(b))b=a
  else b=edge(b,-.12,1,113)??(b-dy/2-.1)
  const gap=b-a<.93?0:b-a
  return {x,top,low,a,b:a+gap,gap,white}
}

function readMouth(sample){
  const columns=[]
  for(let i=-340;i<=340;i++){
    const c=lipSlice(sample,i/4)
    if(c)columns.push(c)
  }
  if(columns.length<80)return null
  const edge=(list)=>{
    // Ignore isolated strokes (dimples, nasolabial folds).
    const start=list.findIndex((c,i)=>i+3<list.length&&Math.abs(c.x-list[i+3].x)<1)
    if(start<0)return null
    const c=list[start],d=list[start+1]
    return {x:c.x-Math.sign(c.x)*.43,y:(c.top+c.low+d.top+d.low)/4}
  }
  const R=edge(columns),L=edge([...columns].reverse())
  if(!R||!L||L.x-R.x<32||L.x-R.x>137)return null
  const half=(L.x-R.x)/2,mid=(L.x+R.x)/2
  // The small local maximum in the upper rim is the Cupid's bow notch,
  // which need not lie halfway between two asymmetric mouth corners.
  let best=-Infinity,shift=mid
  const index=new Map(columns.map(c=>[c.x,c]))
  for(const c of columns){
    if(Math.abs(c.x-mid)>half*.34||Math.abs(c.x)>18)continue
    const dist=Math.max(2,Math.round(half*.15))
    const score=2*c.top-(index.get(c.x-dist)?.top??c.top)-(index.get(c.x+dist)?.top??c.top)-.015*Math.abs(c.x-mid)
    if(score>best){best=score;shift=c.x}
  }
  if(best<.24)shift=mid
  if(Math.abs(shift-mid)<.55)shift=mid
  const center=lipSlice(sample,shift)
  if(!center||!Number.isFinite(center.a)||center.a<214||center.a>270||center.gap>67)return null
  const teeth=center.gap>1.3?clamp(center.white-center.a+.46,0,10):0
  const details=columns.filter(c=>Math.abs(c.x-shift)<half*.86)
  const seam=columns.filter(c=>Number.isFinite(c.a))
  if(!seam.length)return null
  const innerWidth=seam.at(-1).x-seam[0].x-1.1
  const oval=center.gap>1?clamp((1-innerWidth/(2*half))/.185):0
  return {R,L,shift,center,teeth,oval:oval<.04?0:oval>.96?1:oval,details}
}

function chinAndNose(sample,p){
  let chin=-Infinity,center=0,sw=0
  const ys=[]
  for(let x=-30;x<=30;x+=.5){
    for(let y=343;y>=304;y-=.15){
      if(sample(x,y)[1]<207){ys.push([x,y]);chin=Math.max(chin,y);break}
    }
  }
  if(!isFinite(chin))return null
  for(const [x,y] of ys){
    const w=Math.max(0,1-(chin-y)/1.55)
    center+=x*w;sw+=w
  }
  const lateral=clamp(center/sw,-11,11),drop=chin-.57-316
  for(const s of ['R','L']){
    const v=p[s],sgn=s==='R'?-1:1
    v.jawSide=clamp(sgn*lateral/11)
    v.jaw=clamp(drop/24);v.me=clamp(-drop/7.2)
    // Recover nasal height and width from the outer alar stroke. Comparing
    // several points on the curve avoids confusing it with a nasal crease.
    let best=Infinity,nasalX=25,nasalY=204
    function score(x,y){
      let loss=0
      for(let i=0;i<=18;i++){
        const t=i/18,u=1-t
        const dx=-5*u*u*u+6*u*u*t+18*u*t*t-7*t*t*t
        const dy=-11*u*u*u-18*u*u*t+21*u*t*t+9*t*t*t
        const vx=7*u*u+8*u*t-13*t*t,vy=5*u*u+26*u*t+2*t*t
        const len=Math.hypot(vx,vy)
        const cost=(off)=>{
          const [r,g,b]=sample(sgn*(x+dx+off*vy/len),y+dy-off*vx/len)
          return Math.min(1,Math.hypot(r-139,g-115,b-107)/105)
        }
        loss+=cost(0)+.7*Math.abs(cost(.57)-cost(-.57))
      }
      if(loss<best){best=loss;nasalX=x;nasalY=y}
    }
    for(let x=20;x<=25;x+=.5)for(let y=194;y<=204;y+=.5)score(x,y)
    for(const step of [.1,.025]){
      const x=nasalX,y=nasalY
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)score(clamp(x+step*i,20,25),clamp(y+step*j,194,204))
    }
    v.al=clamp((204-nasalY)/10)
    v.na=clamp((25-nasalX)/5)
    let philtrum=220
    for(let y=221;y<=235;y+=.15)for(let x=3.8;x<=7.6;x+=.3){
      const [r,g,b]=sample(sgn*x,y)
      if(Math.abs(r-193)<13&&Math.abs(g-157)<19&&Math.abs(b-142)<16)philtrum=y
    }
    v.ls=clamp((234.25-philtrum)/6)
    // Estimate cheek volume and jaw tension from the lateral silhouette.
    const extent=y=>{
      for(let x=126;x>83;x-=.25)if(sample(sgn*x,y)[1]<207)return x-.6-sgn*lateral*clamp((y-180)/128)
      return 83
    }
    const at222=extent(222),at245=extent(245)
    const profile=y=>107-(15+.15*drop)*(y-202)/(47+.46*drop)
    v.puff=clamp((at222-profile(222)-.36*(at245-profile(245)))/5.65)
    v.ma=clamp((at245-profile(245)-4.9*v.puff)/4.4)
    if(v.puff>.95)v.ma=clamp((at245-111)/5)
    if(v.puff<.095)v.puff=0
  }
  return {drop,lateral}
}


// Invert a monotone cubic's horizontal coordinate. This evaluates the same
// lip segments as the renderer rather than treating them as straight lines.
function lipHeight(segment,x){
  const [y0,x1,y1,x2,y2,end,y3]=segment
  const at=clamp(x/end)
  let t=at
  for(let j=0;j<5;j++){
    const s=1-t
    const x=t*(3*s*s*x1+3*s*t*x2+t*t)
    const velocity=3*(s*s*x1+2*s*t*(x2-x1)+t*t*(1-x2))
    t=clamp(t+(at-x)/Math.max(.02,velocity))
  }
  const s=1-t
  return s*s*s*y0+3*s*t*(s*y1+t*y2)+t*t*t*y3
}

function fitLipContours(p,m,chin){
  const {center:c,teeth,shift,oval}=m
  const width=m.L.x-m.R.x
  for(const s of ['R','L']){
    const v=p[s],sign=s==='R'?-1:1
    const height=250+4*v.jaw-3*v.al-m[s].y
    v.zm=clamp(height/19);v.da=clamp(-height/16)
    v.shift=clamp(sign*(shift-.25*chin.lateral)/15)
    v.oo=clamp((84-width)/38);v.ri=clamp((width-84-24*v.zm)/28)
    v.oval=clamp(oval/Math.max(.1,clamp(c.gap/18)))
    v.press=clamp((17-(c.low-c.top-c.gap))*.1)
    v.show=clamp(teeth/Math.max(.1,Math.min(.91*c.gap,10)))
  }
  const slack=c.gap-mouth(p).raw
  p.L.part=p.R.part=clamp(slack/32)
  p.L.seal=p.R.seal=clamp(-slack/maxLipSeparation)
  const obs=[['drop',chin.drop,3],['shift',shift,2.9],['gap',c.gap,4],
    ['oval',oval,7],['teeth',teeth,2.9],['a',c.a,3],['u',c.top,1.8],['low',c.low,2]]
  const slices=[]
  for(const s of ['R','L']){
    const edge=m[s]
    obs.push([s+'x',edge.x,3.6],[s+'y',edge.y,3.1])
    for(const f of [.15,.3,.5,.69,.81]){
      const x=shift+f*(edge.x-shift)
      const d=m.details.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b)
      for(const [key,mode] of [['top','outerU'],['low','outerD'],['a','innerU'],['b','innerD']]){
        if(!isFinite(d[key])||(key==='b'&&d.gap===0)||(key==='a'&&f>.77&&oval>.5))continue
        obs.push(['slice'+slices.length,d[key],f>.7?.84:1.42])
        slices.push({x:d.x,mode,s})
      }
    }
  }
  const project=p=>{
    const g=mouth(p),v={drop:jawDrop(p),shift:g.shift,gap:g.open,oval:g.oval,teeth:g.teeth,a:g.a,u:g.u,low:g.low}
    const curves={}
    for(const s of ['R','L']){
      v[s+'x']=g.shift+g[s].w;v[s+'y']=g[s].y
      for(const mode of ['innerU','innerD','outerU','outerD'])curves[s+mode]=lipSegment(g,s,mode)
    }
    slices.forEach(({x,mode,s},i)=>{v['slice'+i]=lipHeight(curves[s+mode],x-g.shift)})
    return v
  }
  const names=['zm','zn','ri','da','dimple','oo','press','rollU','rollD','funnel','liftLip','fallLip','part','seal','dl','show','me','jaw','oval','shift','ls']
  const active=names.flatMap(k=>single(k)?[[k,'L']]:[[k,'R'],[k,'L']])
  const fitted=solve(p,obs,project,active)
  // Subpixel slit estimates can sit on a flat part of the contact constraint.
  // Project back to the measured gap after solving the free parameters.
  const g=mouth(fitted),remaining=c.gap-g.raw+32*fitted.L.part
  fitted.R.part=fitted.L.part=clamp(remaining/32)
  fitted.R.seal=fitted.L.seal=clamp(-remaining/maxLipSeparation)
  return fitted
}

export function fitAtlasMouth(sample){
  const p=pose(),chin=chinAndNose(sample,p),m=readMouth(sample)
  if(!chin||!m||!m.details.length)return null
  return fitLipContours(p,m,chin)
}

// A successful match supplies both an editable pose and landmarks for the
// thumbnail overlay. Failures use the normal photographic landmark detector.
export function fitAtlasBitmap(pixels,width,height){
  const sample=atlasSampler(pixels,width,height)
  if(!sample)return null
  const p=fitAtlasMouth(sample)
  if(!p)return null
  fitAtlasEyes(sample,p)
  if(![...Object.values(p.R),...Object.values(p.L)].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return null
  const g=mouth(p),landmarks=[]
  const mark=(x,y)=>landmarks.push(sample.normalized(x,y))
  for(const s of ['R','L']){
    const e=orbit(p[s]),d=s==='R'?-1:1
    mark(d*e.left,e.a);mark(d*65,e.b);mark(d*90,e.t)
    if(e.bottom-e.top>1.5)mark(d*e.irisX,e.irisY)
    mark(d*24,e.inner);mark(d*79,e.outer)
    for(const t of [.2,.4,.6,.8]){
      const u=1-t,x=d*(24*u*u*u+117*u*u*t+189*u*t*t+79*t*t*t)
      for(const y of [e.top,e.bottom])mark(x,u*u*u*e.inner+3*u*t*(y+u-t)+t*t*t*e.outer)
    }
    for(const mode of ['outerU','outerD','innerU','innerD']){
      const segment=lipSegment(g,s,mode)
      for(let i=0;i<=6;i++){
        const x=i*segment[5]/6
        mark(g.shift+x,lipHeight(segment,x))
      }
    }
    mark(d*(25-5*p[s].na),204-10*p[s].al)
  }
  return {values:p,landmarks}
}
