import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pose, set, vectors} from '../src/rig.js'
import {projection} from '../src/geometry.js'
import {drawFace} from '../src/drawing.js'
import {fitAtlasBitmap} from '../src/atlas.js'

const require=createRequire(import.meta.url)
let sharp
try {sharp=require('sharp')} catch (error) {if(error.code!=='MODULE_NOT_FOUND')throw error}

test('blank and unrelated canvases do not enter the illustration solver',()=>{
  for(const value of [0,53,175,255]){
    assert.equal(fitAtlasBitmap(new Uint8ClampedArray(400*480*4).fill(value),400,480),null)
  }
})

// These are freshly rendered combinations, without using the 20 benchmark
// assets. The inversion only sees RGBA bytes and their dimensions.
test('recover independently varied poses at multiple offsets and scales',
  {skip:sharp?false:'install sharp to render the synthetic test fixtures'},async()=>{
    const rows=[]
    for(let i=0;i<12;i++){
      const p=pose()
      const left=i%2?'L':'R'
      set(p,'fi',left,.05+.052*i,false)
      set(p,'fo',left,.48,false)
      set(p,'cs',i%2?'R':'L',.34,false)
      set(p,'arch',left,.29,false)
      set(p,'pa',left,i%3===0?1:.23,false)
      set(p,'up',i%2?'R':'L',.31,false)
      set(p,'zm',left,.2+.05*i,false)
      set(p,'da',i%2?'R':'L',.2,false)
      set(p,'part',left,.07*(i%4),true)
      set(p,'jaw',left,.07*i,true)
      set(p,'show',left,.36,true)
      set(p,'oval',left,.08*i,true)
      set(p,'shift',left,.3,false)
      const width=[360,689,920][i%3],height=Math.round(width*1.28)
      const x=width*(.48+.009*(i%5)),y=height*.057
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" stroke-linecap="round" stroke-linejoin="round"><rect width="100%" height="100%" fill="white"/><g transform="translate(${x} ${y}) scale(${width/310})">${drawFace(p)}</g></svg>`
      const pixels=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
      const fit=fitAtlasBitmap(pixels,width,height)
      assert.ok(fit,`unrecognized portrait ${i}`)
      const target=projection(p),out=projection(fit.values)
      assert.ok(vectors(fit.values).every(v=>Number.isFinite(v.weight)))
      rows.push(['Rcorner','Lcorner','RcornerX','LcornerX','Reye','Leye','LbrowI','RbrowI','gap','width'].map(k=>Math.abs(target[k]-out[k])))
    }
    const errors=rows.flat(),mean=errors.reduce((s,v)=>s+v,0)/errors.length
    assert.ok(mean<1,`mean deviation ${mean}`)
    assert.ok(Math.max(...errors)<5,`peak deviation ${Math.max(...errors)}`)
})
