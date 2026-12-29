// The two halves are named from the subject's perspective (L is screen right).
// Coordinates are in a neutral 300 x 350 drawing. dx is lateral, dy is downward.
export const channels = {
  zm: ['颧大肌','Zygomaticus major','鼻颊','向外上方牵拉嘴角，形成微笑的弧度。', 44,247, 13,-19],
  oc: ['眼轮匝肌 · 眶部','Orbicularis oculi','眉眼','抬升脸颊，眼裂变窄，外眼角出现轻微纹路。', 78,176, 4,-13],
  cs: ['皱眉肌','Corrugator supercilii','眉眼','使眉头靠近并下压，挤压眉间皮肤。', 31,113, -13,12],
  fi: ['额肌 · 内侧','Frontalis, medial','眉眼','向上牵拉内侧眉毛，形成抬眉或忧愁的神态。', 22,83, 0,-20],
  da: ['降口角肌','Depressor anguli oris','口颏','向下牵拉嘴角，使嘴角低于唇缝中点。', 55,269, 5,16],
  jaw:['下颌开合','Jaw opening','口颏','模拟下颌及下牙列下移。这是关节运动的合成控制。',0,307,0,20],
  bd:['降眉肌','Depressor supercilii','眉眼','单独压低内眉，与皱眉肌的内聚分开。',17,122,-1,11],
  arch:['眉弓抬升','Brow arch','眉眼','向上弯起眉毛中段，保留眉头和眉尾。',49,108,0,-11],
  tail:['眉尾下压','Brow tail depression','眉眼','向下压低外侧眉尾，单独调整两眉的倾斜度。',85,119,2,13],
  fo: ['额肌 · 外侧','Frontalis, lateral','眉眼','向上牵拉眉尾，抬高外侧眉弓。', 67,93, 1,-17],
  pa: ['眼轮匝肌 · 睑部','Orbicularis oculi, palpebral','眉眼','收紧上下眼睑，逐渐闭合眼睛。', 49,158, 0,-9],
  tight:['下睑收紧','Lower lid tightener','眉眼','单独抬高下睑，减少下方露白。',67,161,0,-8],
  gazeIn:['视线内转','Medial gaze','眉眼','使虹膜向鼻侧移动。',44,146,-10,0],
  gazeOut:['视线外转','Lateral gaze','眉眼','使虹膜向外眼角移动。',59,146,10,0],
  gazeUp:['视线上移','Upward gaze','眉眼','上移虹膜与瞳孔。',52,141,0,-7],
  gazeDown:['视线下移','Downward gaze','眉眼','下移虹膜与瞳孔。',52,152,0,7],
  up: ['提上睑肌','Levator palpebrae','眉眼','上提眼睑，露出更多虹膜。该肌位于眼眶深部。', 53,134,0,-8],
  pr: ['鼻根肌','Procerus','眉眼','使眉间皮肤下移，鼻梁上方可出现横纹。',0,131,0,9],
  al: ['提上唇鼻翼肌','Levator labii superioris alaeque nasi','鼻颊','抬高鼻翼和上唇内侧，形成皱鼻动作。', 21,193, 2,-11],
  ls: ['提上唇肌','Levator labii superioris','鼻颊','提高上唇，增加上牙露出的范围。', 27,215, 2,-11],
  zn: ['颧小肌','Zygomaticus minor','鼻颊','斜向上提起上唇外侧，协助微笑。', 47,203, 6,-9],
  ma: ['咬肌','Masseter','鼻颊','收紧下颌两侧，模拟咬合时下颌角附近的肌肉隆起。',92,223,2,-15],
  puff:['面颊鼓起','Cheek inflation','鼻颊','模拟口内气压撑开脸颊的形变，颊肌参与控制。',95,203,9,0],
  shift:['口角侧移','Mouth shift','口颏','两侧牵引不均衡，使整个嘴部朝一侧偏移。',63,254,13,0],
  dimple:['口角内收','Dimpler','鼻颊','收紧口角外侧，形成局部凹痕。',66,233,5,-3],
  jawSide:['下颌侧移','Jaw lateral shift','口颏','使颏部和下颌向一侧偏移，带动下唇。',42,289,11,0],
  ri: ['笑肌','Risorius','鼻颊','把口角水平牵向外侧，增加嘴的宽度。', 79,240, 13,-1],
  na: ['鼻肌','Nasalis','鼻颊','控制鼻翼向内收，模拟鼻孔缩窄。', 12,186,-5,1],
  oo: ['口轮匝肌 · 收拢','Orbicularis oris','口颏','把两侧唇缘向中间收拢，嘴唇向前噘起。', 32,244,-16,0],
  press:['口轮匝肌 · 压唇','Lip press','口颏','单独压薄一侧的唇红，不必咬紧牙关。',27,238,0,7],
  funnel:['唇口成圆','Lip funnel','口颏','收窄口角，使唇口更圆。',34,256,-8,1],
  oval:['唇口圆度','Lip aperture curvature','口颏','增加口角两侧的弧度，从扁平唇缝过渡到圆形张口。',0,273,0,9],
  part:['双唇分开','Lips part','口颏','分离上下唇，保持下颌的位置。',0,257,0,16],
  seal:['双唇闭合','Lip seal','口颏','合拢唇缝，可在下颌下降时保持闭口。',0,242,0,10],
  liftLip:['唇中部上移','Lip center lift','口颏','抬起上下唇中部，嘴角保留原有高度。',0,230,0,-12],
  fallLip:['唇中部下移','Lip center drop','口颏','压低唇缝中部，独立于下颌运动。',0,262,0,10],
  rollU:['上唇内卷','Upper lip roll','口颏','使上唇向内卷，减少可见唇红。',12,239,0,6],
  rollD:['下唇内卷','Lower lip roll','口颏','使下唇向内卷，减少可见唇红。',14,262,0,-8],
  show:['露上牙','Upper teeth visibility','口颏','调节唇缝里可见的上牙高度。',0,250,0,10],
  dl: ['降下唇肌','Depressor labii inferioris','口颏','拉低下唇，露出下牙。', 27,268,3,11],
  me: ['颏肌','Mentalis','口颏','上推颏部软组织，使下唇中央微微隆起。', 10,286, 0,-10]
}
export const keys = Object.keys(channels)
export const single = k => channels[k][4] === 0
export const clamp = (a, min=0, max=1) => Math.min(max, Math.max(min,a))
export const presets = {
  '放松': {},
  '喜': {zm:.74,oc:.46,zn:.22,ri:.08,fo:.06},
  '怒': {cs:1,pr:.82,pa:.23,up:.59,press:.88,al:.29,da:.15,ri:.1},
  '哀': {cs:.63,fi:1,da:.86,me:.55,pa:.12,fo:.02},
  '乐': {zm:.96,oc:.91,zn:.48,ls:.44,jaw:.91,show:.95,pa:.36,ri:.18,fo:.12}
}
export function pose(name='放松') {
  const side=()=>Object.fromEntries(keys.map(k=>[k,presets[name][k]||0]))
  return {R:side(), L:side()}
}
export const oppose={gazeIn:'gazeOut',gazeOut:'gazeIn',gazeUp:'gazeDown',gazeDown:'gazeUp',liftLip:'fallLip',fallLip:'liftLip'}
export function set(p,k,side,value,pair,origin=null){
  p[side][k]=clamp(value)
  const other=side==='L'?'R':'L'
  // Opposing pulls are mutually exclusive for the lateral translation control.
  if(k==='shift'||k==='jawSide')p[other][k]=0
  else if (pair||single(k)){
    // Apply equal deltas, preserving any asymmetry recovered from the photo.
    const delta=origin&&!single(k)?origin[other][k]-origin[side][k]:0
    p[other][k]=clamp(p[side][k]+delta)
  }
  if(oppose[k]){
    for(const h of pair||single(k)?['R','L']:[side]){
      if(p[h][k]>0)p[h][oppose[k]]=0
    }
  }
}
export function vectors(p){
  return keys.flatMap(k=> (single(k)?['C']:['R','L']).map(side=>{
    const [name,,,,x,y,dx,dy]=channels[k], s=side==='R'?-1:1, w=p[side==='R'?'R':'L'][k]
    return {key:k, name, side, weight:+w.toFixed(4), x:150+s*x, y, dx:+(s*w*dx).toFixed(3),dy:+(w*dy).toFixed(3)}
  }))
}
