// Use the deformed contours in the current SVG. Test the painted top layer first.
// A round stroke of width 2r around the closed contour covers points within r.
const ctx=document.createElement('canvas').getContext('2d')
ctx.lineJoin=ctx.lineCap='round'
const paths=new WeakMap()
function outline(node){
  if(!paths.has(node)) paths.set(node,new Path2D(node.firstElementChild.getAttribute('d')))
  return paths.get(node)
}
export function nearestMuscle(svg,pt){
  let best=null, limit=14
  const list=svg.querySelectorAll('.bundle')
  for(let i=list.length-1;i>=0;--i){
    const node=list[i], path=outline(node)
    const x=node.dataset.side==='R'?-pt.x:pt.x
    if(ctx.isPointInPath(path,x,pt.y))return node
    ctx.lineWidth=limit*2
    if(!ctx.isPointInStroke(path,x,pt.y))continue
    let lo=0,hi=limit
    for(let j=0;j<7;j++){
      const mid=(lo+hi)/2
      ctx.lineWidth=2*mid
      if(ctx.isPointInStroke(path,x,pt.y))hi=mid
      else lo=mid
    }
    if(!best||hi<limit){
      best=node;limit=hi
    }
  }
  return best
}
