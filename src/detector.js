// The SDK, inference runtime and model are local. Initialize only for photo input.
let detectorPromise;

async function loadDetector() {
  const { FaceLandmarker, FilesetResolver } = await import('../vendor/vision_bundle.mjs');
  const assets = new URL('../vendor', import.meta.url).href;
  const files = await FilesetResolver.forVisionTasks(assets);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: assets + '/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'IMAGE',
    numFaces: 5,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.45,
    minFacePresenceConfidence: 0.5,
  });
}

// Prefer the largest face, with a modest tilt toward the center of the photo.
function prominence(points) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  const d = Math.hypot((left + right - 1) / 2, (top + bottom - 1) / 2);
  return (right - left) * (bottom - top) / (1 + d);
}

/**
 * Input is a decoded HTMLImageElement or a canvas. Landmark coordinates are
 * normalized to the source image. The reported count is limited to five faces.
 */
export async function detectFace(image) {
  if (!(image?.naturalWidth ?? image?.width) || !(image?.naturalHeight ?? image?.height)) {
    throw new Error('图片尚未加载或无法读取，请换一张图片。');
  }
  let detector;
  try {
    detectorPromise ??= loadDetector();
    detector = await detectorPromise;
  } catch (cause) {
    detectorPromise = undefined;
    throw new Error('本地人脸模型加载失败，请用新版浏览器通过网页服务打开，再重试。', { cause });
  }

  let result;
  try {
    result = detector.detect(image);
  } catch (cause) {
    throw new Error('图片分析失败，请换一张清晰的正面照片重试。', { cause });
  }

  const { faceLandmarks, faceBlendshapes } = result;
  if (!faceLandmarks.length) {
    throw new Error('未检测到人脸，请使用光线充足、面部无遮挡的正面照片。');
  }
  const areas = faceLandmarks.map(prominence);
  const index = areas.indexOf(Math.max(...areas));
  const categories = faceBlendshapes[index]?.categories;
  if (!categories?.length || categories.some(c => !Number.isFinite(c.score))) {
    throw new Error('未能提取表情，请换一张更清晰的照片。');
  }
  return {
    scores: Object.fromEntries(categories.map(c => [c.categoryName, c.score])),
    landmarks: faceLandmarks[index].map(({ x, y, z }) => ({ x, y, z })),
    count: faceLandmarks.length,
  };
}

// Sample only the upper half of the inner lip contour. Use coverage of light,
// low-chroma pixels instead of drawing a band of teeth for every open mouth.
export function visibleTeeth(image,landmarks){
  const {width:w,height:h}=image
  const pairs=[[80,88],[81,178],[82,87],[13,14],[312,317],[311,402],[310,318]]
  const strip=pairs.map(([a,b])=>[a,b].map(i=>[landmarks[i].x*w,landmarks[i].y*h]))
  const [a,b]=strip[3]
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<1.5)return 0
  const points=strip.flat()
  const left=Math.floor(Math.min(...points.map(p=>p[0])))
  const top=Math.floor(Math.min(...points.map(p=>p[1])))
  const width=Math.ceil(Math.max(...points.map(p=>p[0])))-left+1
  const height=Math.ceil(Math.max(...points.map(p=>p[1])))-top+1
  const {data}=image.getContext('2d').getImageData(left,top,width,height)
  let count=0,total=0
  for(let i=0;i<strip.length-1;i++)for(let col=0;col<5;col++){
    const t=col/5
    const [u,d]=strip[i].map((point,j)=>point.map((val,k)=>val+(strip[i+1][j][k]-val)*t))
    for(let row=1;row<=7;row++){
      const x=Math.floor(u[0]+(d[0]-u[0])*row/14)-left
      const y=Math.floor(u[1]+(d[1]-u[1])*row/14)-top
      const off=(x+y*width)*4
      const [r,g,b]=data.subarray(off,off+3)
      const luma=.25*r+.6*g+.15*b
      if(luma>95&&g>.75*r&&Math.max(r,g,b)-Math.min(r,g,b)<.36*luma)count++
      total++
    }
  }
  return Math.min(1,Math.max(0,(count/total-.025)*2.6))
}

// The solver uses units of image width on both axes. Keep the original
// normalized landmarks for the reference thumbnail.
export async function detectForFit(image) {
  const data = await detectFace(image)
  const landmarks = data.landmarks.map(t=>({...t, y:t.y*image.height/image.width}))
  const fitData = {...data, landmarks, teeth:visibleTeeth(image,data.landmarks)}
  return {data, fitData}
}
