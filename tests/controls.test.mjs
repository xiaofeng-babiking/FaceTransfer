import test from 'node:test'
import assert from 'node:assert/strict'
import {pose, presets, set, vectors} from '../src/rig.js'
import {poseFromControls} from '../mcp/controls.js'

test('web exports reproduce all 74 controls irrespective of array order and independent rounding', () => {
  const p = pose('喜')
  set(p, 'shift', 'R', .48, false)
  set(p, 'jawSide', 'L', .33, false)
  set(p, 'gazeUp', 'L', .9, false)
  set(p, 'fallLip', 'R', .34, false)
  // 0.00488 rounds to 0.0049 but its 5x displacement rounds to 0.024, not 0.025.
  set(p, 'dimple', 'L', .00488, false)
  set(p, 'jaw', 'L', .00004, false)
  for (const source of [p, ...Object.keys(presets).map(name => pose(name))]) {
    const original = vectors(source)
    const records = JSON.parse(JSON.stringify(original)).reverse()
    const decoded = poseFromControls(records)
    assert.deepEqual(decoded.warnings, [])
    assert.deepEqual(vectors(decoded.pose), original)
  }
})

test('sparse dx/dy inputs mirror horizontal pull, share midline and preserve the rest pose', () => {
  const expected = pose()
  expected.R.zm = .5
  expected.L.zm = .25
  expected.R.jaw = expected.L.jaw = .3
  const input = [
    {key:'zm', side:'R', dx:-6.5, dy:-9.5},
    {key:'zm', side:'L', dx:3.25, dy:-4.75},
    {key:'jaw', side:'C', dx:0, dy:6}
  ]
  const decoded = poseFromControls(input)
  assert.deepEqual(vectors(decoded.pose), vectors(expected))
  assert.deepEqual(decoded.warnings, [])
  assert.deepEqual(poseFromControls([]).pose, pose())
})

test('an override changes only the requested pull and its antagonist', () => {
  const source = pose('乐')
  source.R.shift = .63
  source.R.gazeUp = .2
  source.L.gazeUp = .31
  const expected = structuredClone(source)
  expected.R.zm = .45
  expected.R.shift = 0
  expected.L.shift = .3
  expected.L.gazeUp = 0
  expected.L.gazeDown = .5
  const controls = vectors(source)
  const result = poseFromControls(controls, [
    {key:'zm', side:'R', weight:.45},
    {key:'shift', side:'L', weight:.3},
    {key:'gazeDown', side:'L', dx:0, dy:3.5}
  ])
  assert.deepEqual(result, {pose:expected, warnings:[]})
  assert.deepEqual(controls, vectors(source))
  assert.equal(poseFromControls(controls, [{key:'shift',side:'L',weight:0}]).pose.R.shift, .63)
})

test('dx/dy supersede stale weights, off-axis and out-of-range vectors are constrained', () => {
  const result = poseFromControls([
    {key:'jaw', side:'C', weight:.7, dx:0, dy:4},
    {key:'zm', side:'L', dx:16, dy:-3}, // perpendicular offset from half pull
    {key:'fi', side:'R', dx:0, dy:-32},
    {key:'fi', side:'L', dx:0, dy:1}
  ])
  assert.equal(result.pose.L.jaw, .2)
  assert.equal(result.pose.L.zm, .5)
  assert.equal(result.pose.R.fi, 1)
  assert.equal(result.pose.L.fi, 0)
  assert.equal(result.warnings.length, 4)
})

test('reject malformed controls, duplicated handles and contradictory directions within a batch', () => {
  const zm = {key:'zm', side:'L', weight:.5}
  const invalid = [
    null, {}, [null], [[]], [zm, zm], [{...zm, typo:1}], [{...zm, key:'__proto__'}],
    [{...zm, side:'C'}], [{...zm, key:'jaw'}], [{...zm, dx:2}],
    [{key:'zm', side:'R'}], [{key:'zm', side:'R', dx:'2', dy:-2}],
    [{...zm, x:NaN}], [{...zm, dx:Infinity, dy:0}],
    ...[-.1, 1.1, NaN, '1', null].map(weight => [{...zm, weight}]),
    [{...zm, key:'gazeIn'}, {...zm, key:'gazeOut'}],
    [{...zm, key:'shift'}, {...zm, key:'shift', side:'R'}],
    [{...zm, key:'liftLip', side:'C'}, {...zm, key:'fallLip', side:'C'}]
  ]
  for (const input of invalid) {
    assert.throws(() => poseFromControls(input))
    assert.throws(() => poseFromControls([], input))
  }
})
