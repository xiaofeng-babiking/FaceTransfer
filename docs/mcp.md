# FaceTransfer MCP

通过本地 stdio 连接 Agent。反推、渲染和比较共用网页版的二维模拟脸。无需启动 Python 服务，也无需把照片上传到 GitHub Pages。

## 安装

在项目根目录使用 Node.js 22 或更高版本。

```sh
npm ci
npx playwright install chromium
```

已有 Google Chrome 时可跳过第二步。也可将 `CHROME_PATH` 设为浏览器可执行文件的绝对路径。只有分析真人照片和打开可视化窗口需要浏览器。

使用 Codex CLI 时，在项目根目录注册服务。

```sh
codex mcp add facetransfer -- node "$PWD/mcp/server.js"
```

其他支持 stdio 的客户端可使用下面的配置，把脚本路径换成本机绝对路径。

```json
{
  "mcpServers": {
    "facetransfer": {
      "command": "node",
      "args": ["/path/to/FaceTransfer/mcp/server.js"]
    }
  }
}
```

## 网页可视化

默认在后台运行。在反推或渲染请求中传 `"visualize": true`，首次调用打开本地 FaceTransfer 窗口，后续调用复用该窗口。可以继续拖动肌肉、调节滑杆和导出结果。手动修改只影响网页，如需将修改交回 Agent，导出 JSON 并传入其中的 `controls`。

在启动参数末尾追加 `--visualize` 或设置 `FACETRANSFER_VISUALIZE=1` 可默认打开预览。单次传 `false` 不打开也不改动窗口。**相似度计算始终静默**。窗口关闭后，下次请求显示时会重新打开。没有桌面时仍可取回 PNG，检查 `visualized` 和 `warnings` 即可判断窗口是否显示。

## 三个工具

图片参数接受本机绝对路径或 `data:image/png;base64,...` 一类的完整数据 URI。支持单张 PNG、JPEG、WebP，最大 16 MiB 和 4000 万像素。服务会读取调用者指定的本地图片，并将结果交给 MCP 客户端。连接云端 Agent 时，客户端可能会发送工具参数和结果，请只连接可信客户端。远程 URL 不受支持。

### 1. `analyze_expression` 反推表情

```json
{"image":"/path/to/smile.jpg","visualize":true}
```

返回 `structuredContent.controls` 中的 74 个控制点、拟合方式 `method`、检测到的面孔数 `faces` 和会话内的 `poseId`。MCP 的 `content` 依次为 JSON 文本、肌肉位移图 PNG、表情图 PNG。多人照片优先选择靠近中心且较大的人脸。

控制点由 41 类肌肉功能区、关节和外观控制生成。坐标为 300 × 350 模型单位，向右、向下为正。侧别按人物自身标记，`R` 在画面左侧，`L` 在画面右侧，`C` 为中线。`x/y` 是静息位置，`dx/dy` 是估算的二维偏移，无法据此确定真实肌肉的三维运动或肌力。

### 2. `render_expression` 渲染与微调

直接传入上一步的 `controls` 数组，或只给几个控制点，未指定项保持放松。下例将左右颧大肌都拉至 75%。

```json
{
  "controls": [
    {"key":"zm","side":"R","dx":-9.75,"dy":-14.25},
    {"key":"zm","side":"L","dx":9.75,"dy":-14.25}
  ],
  "visualize":true
}
```

连续微调时使用上次结果的 `poseId`，通过 `overrides` 只改动指定项。下例将下颌开合设为 20%，并微调人物左侧嘴角。

```json
{
  "poseId":"替换为上次返回的 poseId",
  "overrides":[
    {"key":"jaw","side":"C","weight":0.2},
    {"key":"zm","side":"L","weight":0.65}
  ],
  "visualize":true
}
```

- `controls` 和 `poseId` 二选一，都可以叠加 `overrides`。每次返回新的 `poseId`、完整控制点和一张表情 PNG。每个服务进程仅缓存最近 32 份控制点，重启后请传保存的数组。
- 每项使用 `key`、`side` 和一对位移，或给定 0 到 1 的 `weight`。两者不一致时以位移为准。超出牵引范围的位移会投影到有效线段并返回提示。完整清单见 [rig.js](../src/rig.js)。
- 网页导出的 `FaceTransfer/2` JSON 可直接复用其中的 `controls`。如需只改权重，建议使用 `overrides`，避免旧位移覆盖新权重。

### 3. `compare_expressions` 比较表情

```json
{"imageA":"/path/to/reference.jpg","imageB":"/path/to/render.png"}
```

返回总分 `score` 与 `regions` 的眉、眼、口颏、鼻颊四区分数，范围 0–100，越高越相似。可以将前两项工具的表情 PNG 拼成数据 URI 直接比较。

先将两张图拟合到同一模拟脸，再比较轮廓和动作差异。默认区域权重为眉 25%、眼 25%、口颏 40%、鼻颊 10%。[评分方法](../mcp/similarity.js)适合比较多次微调的相对变化。分数不代表统计概率，也不用于判断身份。脸型、遮挡、偏转或光照差异都可能影响结果。

## 验证

`npm test` 运行单元测试和 stdio 端到端测试。使用 `FACETRANSFER_TEST_PREVIEW=1 npm test` 可额外验证桌面窗口开关。
