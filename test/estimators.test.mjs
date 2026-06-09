import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cocomoII, fpEffort, slocEffort, storyPointEffort, median } from '../src/estimators.mjs'

test('cocomoII: effort grows with KSLOC and returns pm+tdev', () => {
  const p = { A: 2.94, B: 0.91, C: 3.67, D: 0.28, sumSF: 18.97, emProduct: 1.0 }
  const small = cocomoII({ ksloc: 5, ...p })
  const big = cocomoII({ ksloc: 50, ...p })
  assert.ok(big.pm > small.pm)
  assert.ok(small.pm > 0 && small.tdev > 0)
})

test('fpEffort: 100 FP at 9 h/FP, 18 PD/PM, 8 h/PD = 6.25 PM', () => {
  const r = fpEffort({ fp: 100, hoursPerFp: 9, pdHours: 8, pdPerPm: 18 })
  assert.ok(Math.abs(r.pm - (100 * 9) / (8 * 18)) < 1e-9)
})

test('slocEffort: 9000 SLOC at 300 LOC/PM = 30 PM', () => {
  assert.equal(slocEffort({ sloc: 9000, locPerPm: 300 }).pm, 30)
})

test('storyPointEffort: 90 SP × 1 PD/SP / 18 PD/PM = 5 PM', () => {
  assert.equal(storyPointEffort({ storyPoints: 90, spToPersonDays: 1, pdPerPm: 18 }).pm, 5)
})

test('median of [3,1,2,4] = 2.5; of [10,8] = 9', () => {
  assert.equal(median([3, 1, 2, 4]), 2.5)
  assert.equal(median([10, 8]), 9)
})
