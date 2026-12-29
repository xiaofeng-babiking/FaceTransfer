# Local MediaPipe Face Landmarker assets

The app loads these files from its own origin. The user's image stays in the browser. No CDN, API key or model download is needed at runtime.

## JavaScript and WebAssembly

- [MediaPipe Tasks Vision 1.5.0 on npm](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0) is distributed under Apache 2.0. The original package's [LICENSE](LICENSE) and [NOTICE](NOTICE) are included here.
- The npm archive integrity is `sha512-xO/MMBsBGxJAdFMWOh4B95tPC4sP1p7qIYL3M3Is69r/h7/Vc0dfYAj4+MQRXQDG8TwwPzflgldiH/2FGrX6EQ==`.
- The two `vision_wasm_internal` files are unchanged copies of the classic loader and its binary in the package's `wasm` directory. Mask tracking, alternative loaders and developer source maps are unnecessary here.
- **Local change to vision_bundle.mjs** — the upstream usage metrics transport (minified class `kh`) has been replaced with an inert sink. It schedules no timer and sends no network requests. The source map reference was removed and a change notice added. Keep the transport disabled if upgrading. Version upgrades require checking the upstream source again.

## Model

- [Original Google-hosted model](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) · Face Landmarker float16, version 1, 3,758,596 bytes. This bundle is unmodified.
- The [model card](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/blob/cfb66f449dc5cb9f8dada3d52174d4cdae1c9ef1/README.md) lists the same SHA-256 and Apache 2.0 license. See the [Google AI Edge Face Landmarker documentation](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) for input and output details.

## SHA-256 of the local files

```
6540b88d1e76e2602a9dde64e2b64e8beaeaa7d6d3f3bd926ecfd978ac94a8d9  vision_bundle.mjs
67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4  vision_wasm_internal.js
19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122  vision_wasm_internal.wasm
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  face_landmarker.task
```
