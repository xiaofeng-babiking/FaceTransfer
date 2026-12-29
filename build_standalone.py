"""Build the self-contained distribution from local JS, styles, and licensed assets."""
import base64
from pathlib import Path
import re

base = Path(__file__).resolve().parent
target = base / 'dist' / 'FaceTransfer.html'
target.parent.mkdir(exist_ok=True)


def packed(path):
    return base64.b64encode((base / path).read_bytes()).decode('ascii')


def inline_module(name):
    source = (base / name).read_text(encoding='utf-8')
    source = re.sub(r"^import .*? from '[.]/.*?'\n", "", source, flags=re.M)
    return re.sub(r'^export ', '', source, flags=re.M)


page = (base / 'index.html').read_text(encoding='utf-8')
page = page.replace('href="./mark.svg"', 'href="mark.svg"')
page = page.replace('"mark.svg"', '"data:image/svg+xml;base64,' + packed('mark.svg') + '"')
page = page.replace('<link rel="stylesheet" href="./style.css">',
                    '<style>' + (base / 'style.css').read_text(encoding='utf-8') + '</style>')
page = page.replace('<script type="module" src="./app.js"></script>', '')
scripts = []
for name in ('rig.js', 'geometry.js', 'inverse.js', 'atlas-eyes.js', 'atlas.js', 'hit.js', 'drawing.js', 'icons.js', 'save.js', 'detector.js', 'app.js'):
    source = inline_module(name)
    if name == 'detector.js':
        start = source.index('  const { FaceLandmarker,')
        end = source.index("    runningMode:", start)
        source = source[:start] + """
  const bytes=id=>Uint8Array.from(atob(document.getElementById(id).textContent.trim()), c=>c.charCodeAt(0));
  const asset=(id,type)=>URL.createObjectURL(new Blob([bytes(id)], {type}));
  const sdk=asset('vision_bundle.mjs','text/javascript');
  const loader=asset('vision_wasm_internal.js','text/javascript');
  const binary=asset('vision_wasm_internal.wasm','application/wasm');
  try {
    const {FaceLandmarker}=await import(sdk);
    const files={wasmLoaderPath:loader,wasmBinaryPath:binary};
    return await FaceLandmarker.createFromOptions(files, {
    baseOptions:{modelAssetBuffer:bytes('face_landmarker.task'),delegate:'CPU'},
""" + source[end:]
        source = source.replace('  });\n}', '  });\n  } finally { [sdk,loader,binary].forEach(url=>URL.revokeObjectURL(url)) }\n}', 1)
    scripts.append(source)

appendix = ''
for asset in ['vision_bundle.mjs','vision_wasm_internal.js','vision_wasm_internal.wasm','face_landmarker.task']:
    appendix += '<script type="application/octet-stream" id="' + asset + '">' + packed('vendor/'+asset) + '</script>\n'
for doc in ['LICENSE','NOTICE','README.md']:
    appendix += '<script type="text/plain" id="attribution-' + doc + '">' + (base/'vendor'/doc).read_text(encoding='utf-8') + '</script>\n'
page = page.replace('</body>',appendix+'<script type="module">\n'+'\n'.join(scripts)+'\n</script>\n</body>')
target.write_text(page,encoding='utf-8')
print(target)
