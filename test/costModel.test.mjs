import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eurFromPm, triangulate, sanityChecks, computeModel } from '../src/costModel.mjs'
import { DEFAULTS } from '../src/defaults.mjs'

test('eurFromPm: 10 PM × 18 PD × 650 = 117000', () => {
  assert.equal(eurFromPm(10, 18, 650), 117000)
})

test('triangulate ignores absent models', () => {
  const t = triangulate({ cocomo: 10, sloc: 8 })
  assert.equal(t.median, 9)
  assert.equal(t.min, 8)
  assert.equal(t.max, 10)
  const t2 = triangulate({ cocomo: 10, fp: 14, sloc: 8, story: 12 })
  assert.equal(t2.median, 11)
})

test('sanityChecks: band order + median-in-spread', () => {
  assert.doesNotThrow(() => sanityChecks({ band: { low: 1, base: 2, high: 3 } }))
  assert.throws(() => sanityChecks({ band: { low: 3, base: 2, high: 1 } }))
  assert.throws(() => sanityChecks({ pm: { median: 99, min: 1, max: 5 } }))
})

test('computeModel produces ordered totals + comparison from a tiny size object', () => {
  const config = structuredClone(DEFAULTS)
  config.segments = [{ id: 'core', label: 'Core', paths: ['src/'], storyPoints: 20 }]
  config.ai = { ...config.ai, estTotalTokensMillions: 1, orchestrationHours: 1, calendarMonths: 1 }
  const size = {
    generatedFrom: 'abc1234',
    perSegment: { core: { slocApp: 5000, slocTest: 3000, fp: 100 } },
    fpInventory: { available: true, totalUfp: 100 },
    totals: { slocApp: 5000, slocTest: 3000, fp: 100 },
  }
  const r = computeModel(config, size)
  assert.ok(r.allCode.totalBand.low <= r.allCode.totalBand.base)
  assert.ok(r.allCode.totalBand.base <= r.allCode.totalBand.high)
  assert.ok(r.appOnly.totalBand.base < r.allCode.totalBand.base) // tests excluded -> cheaper
  assert.equal(typeof r.comparison.savingsPct, 'number')
  assert.ok(r.ai.velocity.speedupX > 0)
})
