import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderReport } from '../src/report.mjs'
import { computeModel } from '../src/costModel.mjs'
import { DEFAULTS } from '../src/defaults.mjs'

function fixture() {
  const config = structuredClone(DEFAULTS)
  config.segments = [{ id: 'core', label: 'Core', paths: ['src/'], storyPoints: 20 }]
  const size = {
    generatedFrom: 'abc1234',
    perSegment: { core: { slocApp: 5000, slocTest: 3000, fp: 100 } },
    fpInventory: { available: true, totalUfp: 100 },
    totals: { slocApp: 5000, slocTest: 3000, fp: 100 },
  }
  return { config, size, results: computeModel(config, size) }
}

test('renderReport returns markdown with totals + comparison + caveats', () => {
  const { config, size, results } = fixture()
  const md = renderReport(results, size, config)
  assert.match(md, /# Development-Cost Evaluation/)
  assert.match(md, /\*\*Total\*\*/)
  assert.match(md, /Comparison/)
  assert.match(md, /Caveats/)
  assert.match(md, /Core/)
})

test('renderReport shows a dash when FP model is absent', () => {
  const config = structuredClone(DEFAULTS)
  config.segments = [{ id: 'core', label: 'Core', paths: ['src/'] }]
  const size = {
    generatedFrom: 'x', perSegment: { core: { slocApp: 5000, slocTest: 0, fp: 0 } },
    fpInventory: { available: false, totalUfp: 0 }, totals: { slocApp: 5000, slocTest: 0, fp: 0 },
  }
  const md = renderReport(computeModel(config, size), size, config)
  assert.match(md, /FP model: skipped/)
})
