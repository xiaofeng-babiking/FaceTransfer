import test from 'node:test'
import assert from 'node:assert/strict'
import {pose, set, keys, presets} from '../src/rig.js'
import {comparePoses} from '../mcp/similarity.js'

function change(p, key, amount = 1, side = 'L') {
  const copy = structuredClone(p)
  set(copy, key, side, amount, false)
  return copy
}

const perfect = {score: 100, regions: {brows: 100, eyes: 100, mouth: 100, cheeks: 100}}

test('expression similarity is symmetric, bounded and maximal for identical poses', () => {
  const values = Object.keys(presets).map(name => pose(name))
  for (const a of values) {
    assert.deepEqual(comparePoses(a, structuredClone(a)), perfect)
    for (const b of values) {
      const result = comparePoses(a, b)
      assert.deepEqual(result, comparePoses(b, a))
      for (const score of [result.score, ...Object.values(result.regions)]) {
        assert.ok(score >= 0 && score <= 100)
      }
      if (a !== b) assert.ok(result.score < 90)
    }
  }
  const smile = pose('喜')
  assert.ok(comparePoses(smile, pose('乐')).score > comparePoses(smile, pose('哀')).score)
})

test('small edits reduce the score smoothly and preserve side information', () => {
  const rest = pose()
  const scores = [.02, .1, .25, .5, 1].map(value => comparePoses(rest, change(rest, 'pa', value)).score)
  assert.ok(scores[0] > 99 && scores[0] < 100)
  assert.ok(scores.slice(1).every((score, i) => score < scores[i]))
  const left = change(rest, 'pa'), right = change(rest, 'pa', 1, 'R')
  const wink = comparePoses(rest, left)
  assert.deepEqual(wink, comparePoses(rest, right))
  assert.ok(comparePoses(left, right).score < wink.score)
  assert.equal(wink.regions.mouth, 100)
  assert.equal(wink.regions.brows, 100)
  assert.equal(wink.regions.cheeks, 100)
  assert.ok(wink.regions.eyes < 50)
})

test('every control has a visible effect when the relevant feature is exposed', () => {
  for (const key of keys) {
    const start = ['oval', 'seal', 'show'].includes(key) ? change(pose(), 'jaw', .7) : pose()
    assert.ok(comparePoses(start, change(start, key)).score < 100, key)
  }
  const {regions} = comparePoses(pose(), change(pose(), 'jaw'))
  assert.deepEqual(regions, {...perfect.regions, mouth: regions.mouth})
  assert.ok(regions.mouth < 50)
})

test('a closed eye hides gaze and a closed mouth hides teeth and aperture shape', () => {
  const wink = change(pose(), 'pa')
  for (const key of ['gazeIn', 'gazeUp', 'up']) {
    assert.deepEqual(comparePoses(wink, change(wink, key)), perfect)
  }
  for (const key of ['show', 'oval', 'seal']) {
    assert.deepEqual(comparePoses(pose(), change(pose(), key)), perfect)
  }
})
