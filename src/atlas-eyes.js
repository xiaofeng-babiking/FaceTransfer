import {clamp} from './rig.js'
import {orbit} from './geometry.js'

// Inverse of the native vector face, operating on aligned RGB pixels only.
// Both halves are sampled in mirrored template coordinates.
export function fitAtlasEyes(sample,p) {
  const median=xs=>xs.sort((a,b)=>a-b)[xs.length>>1]??0
  const ppu=sample.ppu||1
  const sq=x=>x*x
  const channels=['R','L'].map(s=>{
    const sign=s==='R'?-1:1
    const rgb=(x,y)=>sample(sign*x,y)
    const red=(x,y)=>rgb(x,y)[0]
    return {v:p[s],red,rgb}
  })
  // Initial edge from a coarse pass, then locate the half-coverage point.
  function crossing(read,start,end,step,threshold){
    if(read(start)<threshold)return null
    for(let i=start+step;step>0?i<=end:i>=end;i+=step){
      const here=read(i)
      if(here<threshold){
        let lo=i-step,hi=i
        for(let j=0;j<5;j++){
          const mid=(lo+hi)/2
          if(read(mid)<threshold)hi=mid
          else lo=mid
        }
        return (lo+hi)/2
      }
    }
    return null
  }
  function weights(x,px){
    let lo=0,hi=1,c
    for(let j=0;j<15;j++){
      const t=(lo+hi)/2,u=1-t
      c=px.length===3?[u*u,2*u*t,t*t]:[u*u*u,3*t*u*u,3*t*t*u,t*t*t]
      if(c.reduce((sum,a,i)=>sum+a*px[i],0)<x)lo=t
      else hi=t
    }
    return c
  }
  // Linear least squares with row weights. Small, well-conditioned systems.
  function least(rows,n){
    const m=Array.from({length:n},()=>Array(n+1).fill(0))
    for(const [row,y,w=1] of rows)for(let i=0;i<n;i++){
      for(let j=0;j<n;j++)m[i][j]+=w*row[i]*row[j]
      m[i][n]+=w*row[i]*y
    }
    for(let i=0;i<n;i++){
      m[i][i]+=1e-8
      for(let j=0;j<n;j++)if(j!==i){
        const a=m[j][i]/m[i][i]
        for(let k=i;k<=n;k++)m[j][k]-=a*m[i][k]
      }
    }
    return m.map((r,i)=>r[n]/r[i])
  }
  // The glabellar crease is shared by corrugator and procerus. Only its
  // stronger visible component is recoverable, so suppress redundant drive.
  function shade(rgb,x,y,color,width){
    const base=(rgb(x,y-2)[1]+rgb(x,y+2)[1])/2
    const line=rgb(x,y)[1]
    return clamp((base-line)/Math.max(20,base-color)*Math.max(1,1/(ppu*width)))
  }
  function brow({v,rgb,red}){
    const starts=[]
    for(let y=89;y<145;y+=.2){
      const x=crossing(x=>red(x,y),7,23,.5,148)
      if(x!=null)starts.push(x)
    }
    if(!starts.length)return null
    const left=clamp(Math.min(...starts)+4/7,10,16)
    const cs=(16-left)/6
    const rows=[]
    // The brow's upper and lower outlines are both affine in (a,b,t,arch)
    // once the horizontal corrugator displacement is known.
    for(let x=20;x<=85;x+=.85){
      const top=crossing(y=>red(x,y),77,x<31?144:132,.42,144)
      if(top===null)continue
      const h=crossing(y=>255-red(x,y),top+.55,top+18,.42,111)
      if(h===null||h-top<1)continue
      if(x<65){
        const [i,j,k,l]=weights(x,[left,left+14,48,65])
        rows.push([[i+j,k+l,0,-7*k],top+2*j+6*k+l])
      }else{
        const [i,j,k]=weights(x,[65,80,90])
        rows.push([[0,i+j,k,0],top+i-3*j])
      }
      if(x<58){
        const [i,j,k,l]=weights(x,[left+3,left+13,46,58])
        rows.push([[i+j,k+l,0,-7*k],h-8*(i+j)-6*(k+l)])
      }else{
        const [i,j,k]=weights(x,[58,74,90])
        rows.push([[0,i+j,k,0],h-6*i-3*j])
      }
    }
    if(rows.length<30)return null
    let fit=least(rows,4)
    for(let j=0;j<3;j++){
      for(const row of rows)row[2]=1/(1+sq((row[1]-row[0].reduce((s,c,i)=>s+c*fit[i],0))/.18))
      fit=least(rows,4)
    }
    const [a,b,t,arch]=fit
    const fi=[],ridge=[]
    for(let x=10;x<=25;x++){
      const [i,j,k]=weights(x,[2,27,44])
      fi.push(shade(rgb,x,a-14*i-17*j-11*k,158,1.05)/.8)
    }
    for(let x=1;x<=10;x++){
      const [i,j,k]=weights(x,[0,5,11])
      ridge.push(shade(rgb,x,141*(i+k)+139*j,137,1.2))
    }
    return {v,a,b,t,arch,cs,fi:clamp(median(fi)),ridge:median(ridge)}
  }
  const brows=channels.map(brow).filter(Boolean)
  const pr=brows.reduce((low,b)=>Math.min(low,b.ridge),1)
  const drive=pr<.025||brows.every(b=>b.ridge<.8*b.cs+.018)?0:pr
  p.R.pr=p.L.pr=drive
  for(const {v,a,b,t,arch,cs,fi} of brows){
    // Solve under non-negativity constraints. The brow creases disambiguate
    // medial lift from depressor activation which have opposite effects on a.
    const x=[cs,fi,clamp(arch),0,0,0]
    const rows=[
      [[11,-24,0,11,0,0],a-115-3*drive+2*v.zm,1],
      [[1.5,-2,-8,0,-17,0],b-112,1],
      [[-5,5,0,0,-13,13],t-124,.3],
      [[1,0,0,0,0,0],cs,36],
      [[0,1,0,0,0,0],fi,5],
      [[0,0,1,0,0,0],arch,14]
    ]
    for(let pass=0;pass<65;pass++)for(const i of [3,4,5,0,1,2]){
      let s=0,w=.001
      for(const [r,y,h] of rows){
        if(!r[i])continue
        let z=y
        for(let j=0;j<6;j++)if(i!==j)z-=r[j]*x[j]
        s+=z*r[i]*h;w+=sq(r[i])*h
      }
      x[i]=clamp(s/w)
    }
    ;[v.cs,v.fi,v.arch,v.bd,v.fo,v.tail]=x
  }
  for(const side of channels)lids(side)


  function lids({v,red}){
    const points=[]
    for(let x=26;x<77.5;x+=.75){
      const [a,b,c,d]=weights(x,[24,39,63,79])
      const upper=crossing(y=>red(x,y),x<34?134:122,159,.5,148)
      const lower=crossing(y=>red(x,y),168,128,-.42,192)
      if(upper===null||lower===null||lower<=upper)continue
      points.push({x,a,b,c,d,upper,lower})
    }
    if(points.length<28)return
    const closed=median(points.filter(p=>p.x>=40&&p.x<=62).map(p=>p.lower-p.upper))<2.62
    // Closed eyes only have a dark upper stroke. Use the same threshold on
    // both sides to locate its centre independent of image resolution.
    if(closed)for(const pt of points){
      const bottom=crossing(y=>red(pt.x,y),164,128,-.4,148)
      if(bottom!==null)pt.lower=bottom
    }
    let fit=[138,158,.3]
    for(let iteration=0;iteration<6;iteration++){
      const rows=[]
      for(const {a,b,c,d,upper,lower} of points){
        const rest=a*151+d*146+b-c, lift=-1.8*a-3*d
        const u=Math.cbrt(a),t=1-u
        const scale=m=>Math.hypot(1,(u*u*(m+1-151+1.8*fit[2])-4*t*u+t*t*(146-3*fit[2]-m+1))/(15*u*u+48*t*u+16*t*t))
        const w=iteration<2?3:.22
        const yU=(closed?(upper+lower)/2:upper+1.025*scale(fit[0]))-rest
        const yD=closed?yU:lower-.5*scale(fit[1])-rest
        rows.push([[b+c,0,lift],yU,1/(1+sq((yU-(b+c)*fit[0]-lift*fit[2])/w))])
        rows.push([[0,b+c,lift],yD,1/(1+sq((yD-(b+c)*fit[1]-lift*fit[2])/w))])
      }
      fit=least(rows,3)
    }
    const [top,bottom,oc]=fit
    let best=Infinity
    // At fixed cheek raise and blink, lower-lid tightening is determined by
    // the bottom contour. Upper-lid lift then follows from the top contour.
    function candidate(o,h){
      const base=148.5-2.4*o
      const tight=clamp((base+(13.1-11*o)*(1-h)+(2-7*o)*h-bottom)/(9-6*h))
      const up=h>=1?0:clamp((base+(-12.5+3.8*o)*(1-h)+(2-7*o-3*tight)*h-top)/(12*(1-h)))
      const out=orbit({...v,oc:o,pa:h,tight,up})
      const score=sq(out.top-top)+sq(out.bottom-bottom)+3*sq(o-oc)+.007*(sq(h)+sq(tight)+sq(up))
      if(score<best){best=score;Object.assign(v,{oc:o,pa:h,tight,up})}
    }
    for(let i=0;i<=40;i++)for(let j=closed?40:0;j<=40;j++)candidate(i/40,j/40)
    for(const scale of [.004,.0008]){
      const {oc:o,pa:h}=v
      for(let i=-6;i<=6;i++)for(let j=closed?0:-6;j<=6;j++)candidate(clamp(o+i*scale),clamp(h+j*scale))
    }
    v.gazeUp=v.gazeDown=v.gazeIn=v.gazeOut=0
    if(!closed)iris(v,red)
  }
  function iris(v,red){
    const {inner,outer,top,bottom}=orbit(v)
    const samples=[]
    // Only use pixels inside the eyelid mask. Ignore occluded iris portions
    // and compare the iris, pupil and glints directly to their projected disks.
    const stride=.66
    for(let x=31;x<72;x+=stride){
      const [a,b,c,d]=weights(x,[24,39,63,79])
      const y=a*inner+d*outer+b-c
      const end=y+(b+c)*bottom-.68
      for(let h=y+(b+c)*top+1.23;h<end;h+=stride)samples.push([x,h,red(x,h)])
    }
    if(samples.length<15)return
    let best=Infinity,ix=51,iy=146
    const soft=1.5*Math.min(1,ppu/4)
    function trial(cx,cy){
      let err=0
      for(const [x,y,actual] of samples){
        const dx=x-cx,dy=y-cy,r=dx*dx+dy*dy
        let expected=255
        if(r<123){
          expected=144-88*Math.min(1,Math.sqrt(dx*dx+sq(dy-3.7))/13.2)
          expected+=(255-expected)*clamp(.5+soft*(r-106.09)/20.6)
          expected+=(29-expected)*clamp(.5+soft*(29.16-r)/10.8)
          expected+=(255-expected)*clamp(.5+soft*(6.5-sq(dx+3)-sq(dy+4))/5.1)
          expected+=(255-expected)*clamp(.5+soft*(1-sq(dx-4)-sq(dy-2))/2)
        }
        err+=sq(expected-actual)
        if(err>best)return
      }
      if(err<best){best=err;ix=cx;iy=cy}
    }
    trial(51,146)
    for(let x=41;x<=61;x+=1.5)for(let y=139;y<=153;y+=1.5)trial(x,y)
    for(const step of [.4,.1,.025]){
      const x=ix,y=iy
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)trial(clamp(x+step*i,41,61),clamp(y+step*j,139,153))
    }
    v.gazeIn=clamp((51-ix)/10);v.gazeOut=clamp((ix-51)/10)
    v.gazeDown=clamp((iy-146)/7);v.gazeUp=clamp((146-iy)/7)
  }
}
