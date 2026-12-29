"""Create FaceTransfer's single-file, network-free expression comparison from the batch output."""
import argparse
from base64 import b64encode
import json
from pathlib import Path
import struct
from tempfile import NamedTemporaryFile


APP = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT = APP / "output"
METRICS = ("error", "brows", "eyes", "mouth")
VERSIONS = ("before", "after")


def read_batch(folder):
    results = folder / "FaceTransfer-20-results"
    entries = json.loads((results / "results.json").read_text(encoding="utf-8"))
    if sorted(e["id"] for e in entries) != [f"{n:02}" for n in range(1, 21)]:
        raise ValueError("需要编号 01 到 20 的完整结果。")
    images = {}
    rows = []
    for entry in entries:
        key = entry["id"]
        name = entry["name"]
        row = {"id": key, "name": name}
        source = entry["file"]
        if Path(source).name != source:
            raise ValueError(source)
        images[key + "-source"] = folder / "FaceTransfer-20" / source
        for version in VERSIONS:
            controls = json.loads((results / version / (key + ".json")).read_text(encoding="utf-8"))["controls"]
            if len(controls) != 74:
                raise ValueError(f"{key} 的控制点数量不完整")
            row[version] = {"controls": controls}
            for metric in METRICS:
                number = float(entry[version][metric])
                if not 0 <= number <= 100:
                    raise ValueError(f"{key} {version} {metric} 的值超出范围。")
                row[version][metric] = number
            for kind in ("muscles", "face"):
                images[f"{key}-{version}-{kind}"] = results / version / f"{key}-{kind}.png"
        rows.append(row)
    return rows, images


# Store one copy of each PNG. The browser converts it into a reusable local URL
# when the matching row first approaches the viewport.
def write_page(folder):
    rows, images = read_batch(folder)
    document = folder / "FaceTransfer-20-compare.html"
    data = json.dumps(rows, ensure_ascii=False, allow_nan=False).replace("<", "\\u003c")
    header = HEADER.replace("{{MARK}}", (APP / "src" / "mark.svg").read_text(encoding="utf-8"))
    header = header.replace("{{DATA}}", data)
    with NamedTemporaryFile(mode="w", dir=folder, suffix=".html", delete=False,
                            encoding="utf-8") as stream:
        tmp = Path(stream.name)
        try:
            stream.write(header)
            for key, path in images.items():
                raw = path.read_bytes()
                if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise ValueError(f"{path} 不是 PNG 文件。")
                width, height = struct.unpack(">II", raw[16:24])
                if key.endswith("-source"):
                    aspect = width / height
                elif abs(width / height - aspect) > 0.002:
                    raise ValueError(f"{path} 与原图宽高比不同。")
                stream.write(f'<script type="application/octet-stream" id="{key}">')
                stream.write(b64encode(raw).decode("ascii"))
                stream.write("</script>\n")
            stream.write(FOOTER)
        except Exception:
            tmp.unlink(missing_ok=True)
            raise
    tmp.chmod(0o644)
    tmp.replace(document)
    return document


HEADER = r"""<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'">
<title>FaceTransfer · 表情反推对照</title>
<style>
:root{font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#17283f;background:#f4f7fb;--line:#dfe6ef;--ink:#17283f;--blue:#1e5fdb;--muted:#61728b;--pale:#e9f1ff;font-variant-numeric:tabular-nums}
*{box-sizing:border-box}
body,h1,h2,p,figure{margin:0}
button,select,input{font:inherit;color:inherit;cursor:pointer;accent-color:var(--blue)}
select,button{background:#fff;border:1px solid var(--line);border-radius:9px;padding:7px 10px;min-height:36px}
select:hover,button:hover{color:var(--blue);border-color:#96b5ef}
button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #80acff;outline-offset:2px}
button:disabled{cursor:default;color:#b4becd}
.wrap{width:min(94%,1180px);margin-inline:auto}
header{background:#fff;border-bottom:1px solid var(--line)}
.line,.head,.brand,.tools,.entry,.numbers,.numbers span,.layer,.modes,.nav,.switch{display:flex;align-items:center}
.head{height:66px;gap:16px}
.brand{font:700 22px/1 Arial,sans-serif;letter-spacing:-1px;gap:10px}
.brand svg{width:33px;height:33px}
h1{font-size:17px;font-weight:600;border-left:1px solid var(--line);padding-left:16px}
#total{margin-left:auto;color:var(--muted)}
#overview{display:grid;grid-template-columns:repeat(4,1fr);padding:20px 0 5px}
.stat{padding-left:9%;border-left:1px solid #d8e1eb}
.stat:first-child{border:none;padding:0}
.stat p{font-size:13px;color:var(--muted);margin-bottom:4px}
.stat div{display:flex;align-items:center;gap:11px;white-space:nowrap}
.stat b{font-size:clamp(18px,2.2vw,27px);font-weight:650;line-height:1.3;color:var(--blue);letter-spacing:-.02em}
.stat span{font-weight:500;font-size:clamp(14px,1.6vw,19px);color:#576780}
.stat svg{width:20px;color:#8fa1b9}
details{font-size:13px;color:var(--muted);margin:10px auto 4px}
summary{cursor:pointer;width:fit-content}
summary:hover{color:var(--blue)}
details p{padding:8px 0 0;max-width:78em;line-height:1.75}
.offsets{margin:0;padding:12px 4%;border-top:1px solid #e8edf4}
.offsets summary{color:var(--blue);font-weight:550}
.offsets div{overflow:auto;max-height:310px;margin-top:10px}
table{width:100%;border-collapse:collapse;text-align:right;color:var(--ink)}
th,td{padding:7px;border-bottom:1px solid #eef1f7;white-space:nowrap}
th{position:sticky;top:0;background:#f4f7fb}
th:first-child,td:first-child{text-align:left}
td:nth-child(3){background:linear-gradient(90deg,#e5efff var(--weight),transparent var(--weight))}
.tools{position:sticky;top:0;z-index:2;gap:10px;padding:13px 0;background:#f4f7fb}
.modes{padding:3px;gap:2px;background:#e4eaf3;border-radius:11px}
.modes button{color:#50617b;min-height:33px;border:none;background:transparent;font-weight:550;padding:6px 18px}
.modes button[aria-pressed=true]{background:#fff;color:var(--blue);box-shadow:0 1px 4px #263f681c}
.layer{gap:8px;margin-left:16px;white-space:nowrap;color:#495e78;font-size:13px}
.layer input{width:108px;margin:0}
output{min-width:38px;text-align:right}
#sort{margin-left:auto}
article,dialog{border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
article{margin-bottom:20px;scroll-margin-top:calc(var(--offset,70px) + 4px);box-shadow:0 3px 8px #263f6805}
.entry{padding:15px 23px;border-bottom:1px solid #e8edf4;gap:16px}
h2{font-size:19px;font-weight:620;display:flex;align-items:center;gap:11px}
.idx{font:600 15px/1.2 -apple-system,sans-serif;color:var(--blue);background:var(--pale);padding:5px 8px;border-radius:8px}
.numbers{gap:21px;margin-left:auto;font-size:13px;color:var(--muted)}
.numbers span{gap:8px;white-space:nowrap}
.numbers b{font-weight:600;color:#273a56;font-size:15px}
.numbers span:first-child b{color:var(--blue)}
.numbers span:first-child{padding-right:21px;border-right:1px solid var(--line)}
.triple{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:15px 0}
figure+figure{border-left:1px solid #e7ebf1}
figcaption{font-weight:540;color:#475a74;display:flex;align-items:center;justify-content:center;gap:8px}
figcaption::before{content:"";height:8px;width:8px;background:#94a4b8;border-radius:50%}
figure:nth-child(2) figcaption::before{background:#e77e68}
figure:nth-child(3) figcaption::before{background:#2865e8}
.picture{display:block;padding:0;position:relative;width:92%;margin:1px auto 0;border:0;aspect-ratio:348 / 431;cursor:zoom-in;min-height:0}
.picture::after{content:"＋";position:absolute;top:4px;right:0;border-radius:50%;font:500 22px/30px Arial;color:var(--blue);background:var(--pale);width:30px;opacity:0}
.picture:hover::after,.picture:focus-visible::after{opacity:1}
img{display:block;width:100%;height:100%;object-fit:contain}
.pair img+img{position:absolute;inset:0;opacity:var(--alpha,0);pointer-events:none}
footer{font-size:13px;color:var(--muted);text-align:center;padding:6px 0 24px}
dialog{padding:0;width:min(94vw,900px);max-height:96dvh;color:var(--ink);box-shadow:0 25px 88px #17283f33;overflow:auto}
dialog::backdrop{background:#0b1c36a6}
body:has(dialog[open]){overflow:hidden}
dialog .head{padding:0 20px;gap:10px;height:60px;border-bottom:1px solid var(--line)}
#close{margin-left:auto;font:24px/1 sans-serif;padding:1px 10px}
.switch{margin:0 0 0 auto;gap:6px}
.switch button{border:0;color:var(--muted)}
.switch button[aria-pressed=true]{background:var(--pale);color:var(--blue)}
#large{position:relative;width:100%;height:min(70dvh,109vw);margin:6px 0}
.nav{padding:12px 20px;border-top:1px solid var(--line);justify-content:space-between;gap:10px}
.nav button{font-size:13px;white-space:nowrap}
.nav .layer{margin:0}
#title small{font-size:12px;font-weight:500;color:var(--blue);background:var(--pale);padding:4px 8px;border-radius:6px}
[hidden]{display:none!important}
@media(max-width:850px){
  .layer{margin-left:4px;gap:5px}
  .layer input{width:76px}
  .tools{font-size:13px}
  .modes button{padding:5px 12px}
  .numbers{gap:11px}
  .numbers span:first-child{padding-right:11px}
  .entry{padding:12px 16px}
  .stat div{gap:5px}
  .stat{padding-left:6%}
  .stat svg{width:14px}
}
@media(max-width:720px){
  .wrap{width:95%}
  .head{height:54px;gap:10px}
  .brand{font-size:19px;gap:6px}.brand svg{width:27px;height:27px}
  h1{font-size:15px;padding-left:10px}
  #total{font-size:12px}
  #overview{grid-template-columns:repeat(2,1fr);row-gap:12px;padding-top:14px}
  .stat:nth-child(3){border:none;padding:0}
  .stat p{font-size:12px;margin-bottom:0}
  .stat div{gap:7px}
  .tools{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:9px 0}
  #sort,#jump{width:100%;min-width:0;font-size:12px;padding:5px;min-height:32px}
  .modes{align-self:stretch}.modes button{flex:1;min-height:29px;padding:5px 2px}
  .tools .layer{justify-self:end}
  .layer{font-size:12px;margin:0;gap:5px}
  .layer input{width:clamp(53px,16vw,100px)}
  output{min-width:32px}
  .entry{align-items:start;flex-direction:column;padding:10px 12px;gap:7px}
  h2{font-size:16px;gap:7px}.idx{font-size:12px;padding:4px 6px}
  .numbers{width:100%;margin:0;gap:0;justify-content:space-between}
  .numbers span,.numbers b{font-size:clamp(10px,2.8vw,13px);gap:3px}
  .numbers span:first-child{border:none;padding:0}
  article{margin-bottom:12px;border-radius:12px}
  .triple{padding:8px 0 6px}
  figcaption{font-size:12px;gap:4px}figcaption::before{width:6px;height:6px}
  .picture{width:97%}
  dialog .head{height:auto;padding:9px 12px;flex-wrap:wrap}
  .switch{order:3;width:100%;margin:auto;justify-content:center}
  .switch button{padding:5px 9px;font-size:13px}
  .nav{padding:10px 8px;gap:3px}
  .nav button{font-size:12px;padding:5px 7px}
}
@media(max-width:365px){
  .numbers{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px}
  .numbers span{justify-content:space-between}
}
@media print{
  body{background:white}
  .tools,dialog,.picture::after{display:none!important}
  article{break-inside:avoid;box-shadow:none}
}
</style>
<header><div class="wrap head"><div class="brand">{{MARK}}FaceTransfer</div>
<h1>表情反推对照</h1><span id="total">20 组表情</span></div></header>
<main class="wrap">
<section id="overview" aria-label="两种拟合方法的平均误差"></section>
<details><summary>通用拟合 → 轮廓拟合 · 误差越小，图像越接近。查看计算方法</summary>
<p>这 20 张图来自同一张模拟脸。逐张反推时只输入图片，未使用原始表情参数。通用拟合使用照片反推算法，轮廓拟合利用模拟脸的线条和色块。上方数字是这组样本上的平均值。</p>
<p>原图和恢复图按相同的画布位置和比例对齐。眉部、眼部、口部的误差分别为区域内 RGB 通道的平均绝对差除以 255。综合误差按各区域的像素数加权，未计入这三个区域外的头部轮廓。</p>
<p>肌肉位移图反映模型控制点的位移方向。数值只衡量这组模拟图的外观差异，无法验证人体肌肉的实际位移，也无法推断真人照片的恢复精度。</p>
</details>
<div class="tools">
 <div class="modes" role="group" aria-label="拟合方法">
  <button data-version="before">通用拟合</button><button data-version="after" aria-pressed="true">轮廓拟合</button>
 </div>
 <label class="layer">叠加原图<input type="range" min="0" max="100" step="1" value="0" aria-label="在恢复表情上叠加原图"><output>0%</output></label>
 <select id="sort" aria-label="排序方式">
 <option value="id">按编号排列</option><option value="error">综合误差从高到低</option><option value="brows">眉部误差从高到低</option><option value="eyes">眼部误差从高到低</option><option value="mouth">口部误差从高到低</option></select>
 <select id="jump" aria-label="跳至表情"><option value="">跳至表情</option></select>
</div>
<div id="list"></div>
</main>
<footer>点击图片放大，使用 ← 和 → 切换表情，按 Esc 返回。肌肉位移仅作模型示意。</footer>
<dialog id="viewer" aria-labelledby="title">
 <div class="head"><h2 id="title"></h2>
 <div class="switch" role="group" aria-label="查看图层">
 <button data-kind="source">原图</button><button data-kind="muscles">肌肉位移图</button><button data-kind="face">恢复表情</button>
 </div><button id="close" aria-label="关闭放大图">×</button></div>
 <div id="large" class="pair"><img alt=""><img alt=""></div>
 <div class="nav"><button id="prev">← 上一张</button>
 <label class="layer">叠加原图<input type="range" min="0" max="100" step="1" value="0" aria-label="放大图叠加原图"><output>0%</output></label>
 <button id="next">下一张 →</button></div>
</dialog>
<script type="application/json" id="data">{{DATA}}</script>
"""

FOOTER = r"""
<script>
const get=id=>document.getElementById(id)
const all=(sel,root=document)=>[...root.querySelectorAll(sel)]
const rows=JSON.parse(get('data').textContent).sort((a,b)=>a.id.localeCompare(b.id))
const metrics={error:'综合',brows:'眉部',eyes:'眼部',mouth:'口部'}
const labels={source:'原图',muscles:'肌肉位移图',face:'恢复表情'}
const versions={before:'通用拟合',after:'轮廓拟合'}
const pct=x=>x>0&&x<.005?'<0.005%':x.toFixed(2)+'%'
const mean=(v,k)=>rows.reduce((sum,d)=>sum+d[v][k],0)/rows.length
const dialog=get('viewer'),list=get('list'),sort=get('sort'),jump=get('jump')
let version='after',order=[...rows],active,kind
const arrow='<svg viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-label="变为"><path d="M2 8H22M16 2L22 8 16 14"/></svg>'
for(const [k,label] of Object.entries(metrics)){
  const stat=document.createElement('div')
  stat.className='stat'
  stat.innerHTML=`<p>${label}平均误差</p><div><span></span>${arrow}<b></b></div>`
  stat.querySelector('span').textContent=pct(mean('before',k))
  stat.querySelector('b').textContent=pct(mean('after',k))
  get('overview').append(stat)
}

const assets=new Map()
function imageURL(id,which,mode=version){
  const key=which==='source'?id+'-source':id+'-'+mode+'-'+which
  if(!assets.has(key)){
    const script=get(key), code=script.textContent
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(code):Uint8Array.from(atob(code),c=>c.charCodeAt(0))
    assets.set(key,URL.createObjectURL(new Blob([bytes],{type:'image/png'})))
    script.remove()
  }
  return assets.get(key)
}

const cards=new Map()
function fill(card){
  if(card.dataset.version===version)return
  for(const frame of all('.picture',card)){
    const which=frame.dataset.kind
    const id=card.dataset.id
    frame.firstChild.src=imageURL(id,which)
    if(which==='face')frame.lastChild.src=imageURL(id,'source')
  }
  card.dataset.version=version
}

const watch=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    target.near=isIntersecting
    if(isIntersecting)fill(target)
  }
},{rootMargin:'800px 0px'})

for(const row of rows){
  const card=document.createElement('article')
  card.dataset.id=row.id
  card.innerHTML=`<div class="entry"><h2><span class="idx">${row.id}</span></h2>
    <div class="numbers" aria-label="各区域误差"></div></div><div class="triple"></div>`
  card.querySelector('h2').append(row.name)
  for(const [key,label] of Object.entries(metrics)){
    const item=document.createElement('span')
    item.innerHTML=`${label}<b data-metric="${key}"></b>`
    card.querySelector('.numbers').append(item)
  }
  for(const [k,text] of Object.entries(labels)){
    const fig=document.createElement('figure')
    fig.innerHTML=`<figcaption>${text}</figcaption><button class="picture pair" data-kind="${k}"><img decoding="async" alt="">${k==='face'?'<img decoding="async" alt="">':''}</button>`
    const button=fig.querySelector('button')
    if(row===rows[0])for(const img of all('img',button))img.decoding='sync'
    button.setAttribute('aria-label','放大'+row.name+text)
    button.onclick=()=>{active=row;kind=k;showLarge();dialog.showModal()}
    card.querySelector('.triple').append(fig)
  }
  const panel=document.createElement('details')
  panel.className='offsets'
  panel.innerHTML='<summary>查看 74 个控制点的强度与位移</summary><p>按强度排序。位移相对放松脸计算，单位为模型坐标。向右为 X 正方向，向下为 Y 正方向。</p><div><table><thead><tr><th>肌肉或动作</th><th>画面位置</th><th>强度</th><th>ΔX</th><th>ΔY</th></tr></thead><tbody></tbody></table></div>'
  panel.ontoggle=()=>{if(panel.open)showControls(panel,row)}
  card.append(panel)
  cards.set(row.id,card)
  watch.observe(card)
  jump.add(new Option(row.id+'　'+row.name,row.id))
}

function showControls(panel,row){
  const body=panel.querySelector('tbody')
  const signed=n=>(n>0?'+':'')+n.toFixed(3)
  body.replaceChildren()
  for(const item of [...row[version].controls].sort((a,b)=>b.weight-a.weight)){
    const tr=body.insertRow()
    const position={R:'左侧',L:'右侧',C:'中线'}[item.side]
    const weight=(100*item.weight).toFixed(1)+'%'
    for(const value of [item.name,position,weight,signed(item.dx),signed(item.dy)])tr.insertCell().textContent=value
    tr.style.setProperty('--weight',weight)
  }
}

function arrange(){
  const m=sort.value
  order=[...rows]
  if(m!=='id')order.sort((a,b)=>b[version][m]-a[version][m])
  for(const row of order){
    const card=cards.get(row.id)
    const panel=card.querySelector('.offsets')
    if(panel.open)showControls(panel,row)
    for(const field of all('[data-metric]',card)){
      field.textContent=pct(row[version][field.dataset.metric])
    }
    if(card.near)fill(card)
    list.append(card)
  }
  for(const b of all('button[data-version]'))b.setAttribute('aria-pressed',b.dataset.version===version)
}
function scrollToCard(id){
  const card=cards.get(id)
  fill(card)
  document.documentElement.style.setProperty('--offset',document.querySelector('.tools').offsetHeight+'px')
  card.scrollIntoView({block:'start'})
}
sort.onchange=()=>{arrange();scrollToCard(order[0].id)}
jump.onchange=()=>{if(jump.value)scrollToCard(jump.value);jump.value=''}
for(const b of all('button[data-version]'))b.onclick=()=>{
  if(version===b.dataset.version)return
  const prior=order.find(d=>cards.get(d.id).getBoundingClientRect().bottom>window.innerHeight*.42)
  const top=prior?cards.get(prior.id).getBoundingClientRect().top:0
  version=b.dataset.version
  arrange()
  // Preserve the current expression when a new error ranking reorders the rows.
  if(prior&&sort.value!=='id'&&window.scrollY>0){
    window.scrollBy(0,cards.get(prior.id).getBoundingClientRect().top-top)
  }
}

function opacity(value){
  for(const input of all('.layer input')){
    input.value=value
    input.nextElementSibling.textContent=value+'%'
  }
  document.documentElement.style.setProperty('--alpha',value/100)
}
for(const input of all('.layer input'))input.oninput=()=>opacity(input.value)

function showLarge(){
  const title=get('title')
  title.textContent=active.id+'　'+active.name
  if(kind!=='source'){
    const label=document.createElement('small')
    label.textContent=versions[version]
    title.append(label)
  }
  const img=get('large').firstElementChild
  img.src=imageURL(active.id,kind)
  img.alt=active.name+' · '+labels[kind]+(kind==='source'?'':' · '+versions[version])
  img.nextElementSibling.hidden=kind!=='face'
  if(kind==='face')img.nextElementSibling.src=imageURL(active.id,'source')
  dialog.querySelector('.layer').hidden=kind!=='face'
  get('prev').disabled=active===order[0]
  get('next').disabled=active===order.at(-1)
  for(const b of all('button[data-kind]',dialog))b.setAttribute('aria-pressed',b.dataset.kind===kind)
}
for(const b of all('button[data-kind]',dialog))b.onclick=()=>{kind=b.dataset.kind;showLarge()}
function step(n){
  const next=order[order.indexOf(active)+n]
  if(next){active=next;showLarge()}
}
get('prev').onclick=()=>step(-1)
get('next').onclick=()=>step(1)
dialog.onkeydown=e=>{
  if(e.target.type==='range')return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault()
    step(e.key==='ArrowLeft'?-1:1)
  }
}
get('close').onclick=()=>dialog.close()
dialog.onclick=e=>{
  if(e.target!==dialog)return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)dialog.close()
}
dialog.onclose=()=>{
  const card=cards.get(active.id)
  const rect=card.getBoundingClientRect()
  if(rect.top>=innerHeight||rect.bottom<100)scrollToCard(active.id)
}
window.onbeforeprint=()=>cards.forEach(fill)
opacity(0)
arrange()
fill(list.firstElementChild)
</script>
</html>
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT,
                        help="Parent folder of FaceTransfer-20/ and FaceTransfer-20-results/")
    print(write_page(parser.parse_args().output_dir.resolve()))
