import {projection} from '../src/geometry.js'
import {clamp, single} from '../src/rig.js'

// Compare both fitted expressions on the same neutral face. The denominators
// approximate a pronounced movement in the rig's 300 × 350 coordinate system.
const weights = {brows: .25, eyes: .25, mouth: .4, cheeks: .1}
const actions = {
  brows: ['fi', 'fo', 'bd', 'arch', 'cs', 'tail', 'pr'],
  eyes: ['pa', 'tight', 'oc'],
  mouth: ['zm', 'da', 'zn', 'ri', 'ls', 'dl', 'me', 'dimple', 'oo', 'press', 'funnel', 'rollU', 'rollD'],
  cheeks: ['al', 'oc', 'puff', 'na', 'ma']
}

function differences(a, b) {
  const x = projection(a), y = projection(b)
  const delta = (key, span) => (x[key] - y[key]) / span
  const brows = [], eyes = [], cheeks = []
  const mouth = [delta('gap', 40), delta('chin', 24), delta('chinX', 11),
    delta('shift', 15), delta('lip', 15), delta('teeth', 10),
    .6 * (a.L.oval * clamp(x.gap / 18) - b.L.oval * clamp(y.gap / 18))]
  for (const s of ['R', 'L']) {
    const move = (key, span) => delta(s + key, span)
    brows.push(move('browI', 21), move('browM', 17), move('tail', 15))
    // The pupil is unobservable if either eye is shut.
    const visible = clamp(Math.min(x[s + 'eye'], y[s + 'eye']) / 12)
    eyes.push(move('eye', 19), move('lid', 12),
      visible * move('irisX', 14), visible * move('irisY', 10))
    mouth.push(move('corner', 19), move('cornerX', 19), move('rim', 13), move('lower', 30))
    cheeks.push(move('ala', 10), a[s].puff - b[s].puff,
      a[s].ma - b[s].ma, a[s].na - b[s].na)
  }
  return {brows, eyes, mouth, cheeks}
}

// Squared L4 distance keeps a localized change (e.g. one wink) visible without
// amplifying many small fitting errors or dividing by unrelated idle channels.
const energy = values => Math.sqrt(values.reduce((sum, v) => sum + v ** 4, 0))
const score = d => +(100 * Math.exp(-d)).toFixed(3)

export function comparePoses(a, b) {
  const shape = differences(a, b)
  const regions = {}
  let total = 0
  for (const [region, weight] of Object.entries(weights)) {
    const controls = actions[region].flatMap(k => single(k)
      ? [a.L[k] - b.L[k]]
      : [a.L[k] - b.L[k], a.R[k] - b.R[k]])
    const distance = .8 * energy(shape[region]) + .2 * energy(controls)
    regions[region] = score(distance)
    total += weight * distance
  }
  return {score: score(total), regions}
}
