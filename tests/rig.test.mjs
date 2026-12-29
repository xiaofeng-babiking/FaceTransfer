import test from 'node:test'
import assert from 'node:assert/strict'
import {pose,keys,set,vectors,presets} from '../src/rig.js'
import {orbit, mouth, projection} from '../src/geometry.js'
import {drawFace} from '../src/drawing.js'
import {measure,estimate} from '../src/inverse.js'

function close(a,b,tolerance=1e-7){
  assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b}`)
}

test('small linked changes preserve asymmetry and single-sided changes remain local',()=>{
  const p=pose()
  p.R.zm=.5;p.L.zm=.23
  const start=structuredClone(p)
  set(p,'zm','R',.501,true,start)
  close(p.L.zm,.231)
  set(p,'press','L',.6,false)
  assert.equal(mouth(p).R.thickU,8)
  assert.ok(mouth(p).L.thickU<8)
  assert.equal(vectors(p).length,74)
  assert.equal(keys.length,41)
})

test('lip separation and jaw position can vary independently, without exposed teeth on contact',()=>{
  const p=pose()
  set(p,'part','L',.5,false)
  assert.equal(projection(p).gap,16)
  assert.equal(projection(p).chin,projection(pose()).chin)
  for(const k of ['dl','ls','al','funnel','jaw','part','seal','show'])set(p,k,'L',1,true)
  assert.ok(projection(p).chin>projection(pose()).chin)
  assert.equal(projection(p).gap,0)
  assert.equal(projection(p).teeth,0)
})

test('eyelids remain ordered, including full squint with blink',()=>{
  for(const oc of [0,.4,1])for(const tight of [0,.7,1])for(const up of [0,1])for(const pa of [0,.3,.9,1]){
    const e=orbit({...pose().L,oc,tight,up,pa})
    assert.ok(e.top<=e.bottom)
    if(pa===1)assert.equal(e.top,e.bottom)
  }
})

test('all presets and single channels draw finite SVG paths',()=>{
  const poses=Object.keys(presets).map(n=>pose(n))
  for(const k of keys){
    const p=pose();set(p,k,'R',1,false);poses.push(p)
  }
  for(const p of poses)for(const dissect of [true,false]){
    assert.doesNotMatch(drawFace(p,{dissect,arrows:true,roll:15}),/NaN|undefined|Infinity/)
    assert.ok(Object.values(projection(p)).every(Number.isFinite))
  }
})

// Synthetic frontal landmarks. The two eyes have a naturally narrow aperture.
function sample(){
  const landmarks=Array.from({length:478},()=>({x:0,y:0,z:0}))
  const put=(indices,x,y)=>indices.forEach(i=>landmarks[i]={x,y,z:0})
  put([33],-79,0);put([263],79,0);put([133],-24,0);put([362],24,0)
  put([159,160,158,386,385,387],0,-4);put([145,144,153,374,380,373],0,4)
  put([61],-50,110);put([291],50,110);put([13,14],0,110);put([152],0,176)
  return {landmarks,scores:{},teeth:0}
}

test('observations are invariant to scale, translation, and in-plane head tilt',()=>{
  const a=sample(), b=sample()
  b.landmarks=b.landmarks.map(({x,y})=>({x:2+.006*x-.008*y,y:1+.008*x+.006*y,z:0}))
  const f=measure(a),g=measure(b)
  for(const k of Object.keys(f))close(f[k],g[k])
  assert.throws(()=>measure({landmarks:b.landmarks.map(()=>({x:0,y:0}))}),/关键点/)
})

test('same-person calibration removes resting shape and tracks one-sided corner motion',()=>{
  const rest=sample(),target=sample()
  const neutral=projection(pose()),calibrated=projection(estimate(target,rest))
  for(const key of Object.keys(neutral))close(neutral[key],calibrated[key])
  target.landmarks[61].y-=8
  const fit=projection(estimate(target,rest))
  close(fit.Rcorner,neutral.Rcorner-8,.5)
  close(fit.Lcorner,neutral.Lcorner,.5)
  close(fit.gap,0)
})

test('visible aperture overrides an inconsistent high lip-seal score',()=>{
  const target=sample()
  target.landmarks[14].y+=24
  target.scores.mouthClose=.95
  const fit=projection(estimate(target,sample()))
  close(fit.gap,24,1)
})
