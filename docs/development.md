# 本地运行与开发

[项目首页](../README.md) · [使用指南](guide.md)

## 在本地运行

使用 Python 3 和支持 WebAssembly 的现代浏览器即可。模型和运行库已随项目提供。

```sh
git clone https://github.com/xiaofeng-babiking/FaceTransfer.git
cd FaceTransfer
python3 tools/server.py
```

在浏览器打开 [http://127.0.0.1:5182/](http://127.0.0.1:5182/)。可用 `python3 tools/server.py 8080` 更换端口。

## 单文件离线版

运行 `python3 tools/build_standalone.py`，然后用浏览器打开 `dist/FaceTransfer.html`，无需本地服务。

## 目录

| 路径 | 用途 |
| --- | --- |
| [index.html](../index.html) | 网页入口，GitHub Pages 从 `main` 的根目录发布 |
| [src/](../src/) | 界面、肌肉控制、表情拟合、SVG 绘制及导出 |
| [mcp/](mcp.md) | 本地 MCP 服务、向量微调、相似度比较与网页预览 |
| [vendor/](../vendor/README.md) | MediaPipe 运行库、模型及第三方声明 |
| [tools/](../tools/) | 本地服务和离线打包 |
| [tools/benchmark/](../tools/benchmark/) | 20 组表情对照工具 |
| [tests/](../tests/) | 单元测试 |

## 测试

以下开发工具使用 Node.js 和 npm。安装开发依赖后执行单元测试，覆盖联动、闭眼、闭唇、非对称表情、姿势归一化和静息校准和 MCP 工具调用。

```sh
npm ci
npm test
```

### 可选的 20 组表情对照

保持本地服务运行，在项目根目录的另一个终端执行下列命令。工具会生成 20 张模拟脸，逐张送入网页，比较通用照片拟合与模拟脸轮廓拟合的结果。可以设置 `FACETRANSFER_URL` 指向其他本机端口，或用 `CHROME_PATH` 指向已安装的 Chrome 替代 Playwright 的 Chromium。

```sh
npx playwright install chromium
node tools/benchmark/generate20.mjs
node tools/benchmark/measure20.cjs before
node tools/benchmark/measure20.cjs after
python3 tools/benchmark/make_gallery.py
node tools/benchmark/export_panels.cjs
python3 tools/benchmark/pack_results.py
```

打开 `output/FaceTransfer-20-compare.html` 查看原图、肌肉位移图和恢复表情。可切换两种拟合方式、叠加原图、按误差排序，或展开各控制点的位移表。`output/FaceTransfer-20-results.zip` 包含对照图和数据。

两轮测试使用同一版本的网页和绘制代码。`before` 仅在测试浏览器内跳过模拟脸检测，`after` 使用正常流程。综合误差为眉、眼、口三个区域的 RGB 通道平均绝对差除以 255，按区域像素数加权。这组同源模拟图用于回归检查，无法用于评估真人照片的恢复精度。

## 拟合方法和范围

MediaPipe Face Landmarker 提供 478 个关键点与 52 项分类输出。程序从关键点中选取眼睑、瞳孔、眉线、鼻翼、唇缘、口角和下巴等位置，消除平面旋转与尺度差，并对左右转头做有限补偿。模型先根据动作分数估计初值，再用有界阻尼最小二乘拟合模拟脸轮廓。目标函数同时考虑几何误差与偏离初值的程度。渲染器与拟合器共用主要曲线参数，部分观测量由曲线采样近似。不同的控制组合可能产生相近的体表轮廓。

41 种控制项包括肌肉功能区、关节运动和表情外观。JSON 格式标识为 `FaceTransfer/2`，74 个控制点包含名称、侧别、权重、静息位置 x/y 和示意位移 dx/dy。坐标系为 300 × 350 个模型单位，原点在左上，X 向右，Y 向下。R 是人物自身右侧（画面左侧），L 是人物自身左侧，C 在中线。预览倾角单独保存在 `previewRollDegrees`。

## 模拟脸的图像反推

导入单张完整的正立模拟脸时，`atlas.js` 先检查配色、额头、耳廓和鼻尖的位置，再从轮廓估计缩放和平移。没有通过匹配的图片继续使用通用照片流程。识别为模拟脸后会取消已有的真人校准，按模拟脸本身的静息形状处理。关键点开关在此模式下显示拟合轮廓的采样位置。

- `atlas-eyes.js` 在双侧独立拟合眉线和眼睑。闭眼时不从不可见的眼球猜测视线，睁眼时在睑缝里拟合虹膜位置。
- `atlas.js` 从唇缘、口内、牙齿、鼻翼、脸颊及下颌测量局部几何。与 SVG 共享 `geometry.js` 中的唇线贝塞尔曲线，用 `inverse.js` 中带边界和正则项的最小二乘求解器调整口部。图像输入只需解码后的 RGBA 像素及宽高。没有通过文件名或预设权重查表。
- 模型内可能存在多组近似等效的控制值。外观拟合良好仍不能唯一确定原始驱动参数。明显旋转、裁切、换色、缩放过度或非原生画风可能导致轮廓拟合失败。
