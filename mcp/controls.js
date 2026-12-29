import {channels, clamp, oppose, pose, set, single} from '../src/rig.js'

const fields = new Set(['key', 'side', 'weight', 'dx', 'dy', 'name', 'x', 'y'])

// vectors() independently rounds weights to four decimals and offsets to
// three. Recover a value consistent with all three when reloading an export.
function exportedWeight(weight, dx, dy, ax, ay) {
  if (dx === +(weight*ax).toFixed(3) && dy === +(weight*ay).toFixed(3)) return weight
  let lo = Math.max(0, weight - .00005), hi = Math.min(1, weight + .00005)
  for (const [d, a] of [[dx, ax], [dy, ay]]) {
    if (!a) {
      if (d !== 0) return
      continue
    }
    const tolerance = .0005 / Math.abs(a)
    lo = Math.max(lo, d/a - tolerance)
    hi = Math.min(hi, d/a + tolerance)
  }
  if (lo <= hi) return (lo + hi) / 2
}

function decode(record, id, warnings) {
  const {key, side, weight, dx, dy} = record
  if (weight !== undefined && (weight < 0 || weight > 1))
    throw Error(`${id}.weight must be in [0, 1]`)
  if (dx === undefined && dy === undefined && weight !== undefined) return weight
  if (dx === undefined || dy === undefined) throw Error(`${id} requires both dx and dy, or weight alone`)

  const ax = (side === 'R' ? -1 : 1) * channels[key][6], ay = channels[key][7]
  if (weight !== undefined) {
    const original = exportedWeight(weight, dx, dy, ax, ay)
    if (original !== undefined) return original
    warnings.push(`${id}: dx/dy supersede the inconsistent weight.`)
  }
  // Each handle is constrained to the segment from neutral to full pull.
  const squared = ax*ax + ay*ay
  const projection = dx*(ax/squared) + dy*(ay/squared)
  const value = clamp(projection)
  if (Math.hypot(dx - value*ax, dy - value*ay) > .001)
    warnings.push(`${id}: displacement projected onto the allowed pull segment.`)
  return value
}

function apply(p, records, label, warnings) {
  if (!Array.isArray(records)) throw Error(`${label} must be an array`)
  const seen = new Set(), active = new Set()
  for (const [index, r] of records.entries()) {
    const path = `${label}[${index}]`
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw Error(`${path} must be a control object`)
    for (const field of Object.keys(r)) {
      if (!fields.has(field)) throw Error(`${path} contains an unknown field`)
      if (['key','name','side'].includes(field) ? typeof r[field] !== 'string' : !Number.isFinite(r[field]))
        throw Error(`${path}.${field} has an invalid value`)
    }
    const {key, side} = r
    if (!Object.hasOwn(channels, key)) throw Error(`${path}.key is not a known control`)
    if (single(key) ? side !== 'C' : side !== 'R' && side !== 'L')
      throw Error(`${path}.side for ${key} must be ${single(key) ? 'C' : 'L or R'}`)
    const id = `${key}.${side}`
    if (seen.has(id)) throw Error(`Duplicate ${id} in ${label}`)
    seen.add(id)
    const value = decode(r, id, warnings)
    const lateral = key === 'shift' || key === 'jawSide'
    if (value > 0) {
      const opposite = lateral ? `${key}.${side === 'R' ? 'L' : 'R'}` : `${oppose[key]}.${side}`
      if (active.has(opposite)) throw Error(`Conflicting ${id} and ${opposite} in ${label}`)
      active.add(id)
    }
    // rig.set clears the other lateral direction even on a zero. A full
    // export always includes that zero, so only clear its own entry here.
    if (lateral && value === 0) p[side][key] = 0
    else set(p, key, side === 'C' ? 'L' : side, value, false)
  }
}

export function poseFromControls(controls, overrides = []) {
  const p = pose(), warnings = []
  apply(p, controls, 'controls', warnings)
  apply(p, overrides, 'overrides', warnings)
  return {pose: p, warnings}
}
