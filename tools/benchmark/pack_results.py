"""Package the exported comparison panels, pose vectors and paired region scores."""
from pathlib import Path
import csv
import json
from zipfile import ZipFile, ZIP_DEFLATED

out = Path(__file__).resolve().parents[2] / 'output'
base = out / 'FaceTransfer-20-results'
samples = json.loads((base / 'results.json').read_text(encoding='utf-8'))
assert len(samples) == 20
archive = out / 'FaceTransfer-20-results.zip'
methods = {'before': '通用拟合', 'after': '轮廓拟合'}
fields = ('error', 'brows', 'eyes', 'mouth')
labels = ('综合', '眉部', '眼部', '口部')

with (base / 'metrics.csv').open('w', encoding='utf-8-sig', newline='') as f:
    writer = csv.writer(f)
    writer.writerow(['编号', '表情'] + [v + label + '误差(%)' for v in methods.values() for label in labels])
    for item in samples:
        writer.writerow([item['id'], item['name']] + [item[v][k] for v in methods for k in fields])

with (base / 'controls.csv').open('w', encoding='utf-8-sig', newline='') as f:
    writer = csv.writer(f)
    writer.writerow(['编号', '表情', '拟合方法', '控制项', '名称', '画面位置', '权重', '静息X', '静息Y', 'ΔX', 'ΔY'])
    for item in samples:
        for v in methods:
            points = json.loads((base / v / (item['id'] + '.json')).read_text(encoding='utf-8'))['controls']
            assert len(points) == 74
            for pt in points:
                side = {'R': '左侧', 'L': '右侧', 'C': '中线'}[pt['side']]
                writer.writerow([item['id'], item['name'], methods[v], pt['key'], pt['name'], side] +
                                [pt[k] for k in ('weight', 'x', 'y', 'dx', 'dy')])

with ZipFile(archive, 'w', compression=ZIP_DEFLATED) as package:
    for name in ('metrics.csv', 'controls.csv', 'results.json'):
        package.write(base / name, name)
    for item in samples:
        package.write(base / 'panels' / item['file'], '三列对照/' + item['file'])
        package.write(out / 'FaceTransfer-20' / item['file'], '原图/' + item['file'])
        for v, label in methods.items():
            for ext in ('-muscles.png', '-face.png', '-face.svg', '.json'):
                package.write(base / v / (item['id'] + ext), label + '/' + item['file'][:-4] + ext)

with ZipFile(archive) as package:
    assert package.testzip() is None and len(package.namelist()) == 203
print(archive)
