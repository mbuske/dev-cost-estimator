import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig, scaffoldConfig } from '../src/config.mjs'

function tmp() {
  return mkdtempSync(join(tmpdir(), 'dce-cfg-'))
}

test('loadConfig with no file -> single-segment defaults', () => {
  const d = tmp()
  const { config, singleSegment } = loadConfig(d)
  assert.equal(singleSegment, true)
  assert.equal(config.segments.length, 1)
  assert.equal(config.segments[0].id, 'all')
  assert.equal(config.rateScenarios.base.eurPerPd, 650) // from defaults
  rmSync(d, { recursive: true, force: true })
})

test('loadConfig merges overrides + keeps segments', () => {
  const d = tmp()
  writeFileSync(
    join(d, '.costmodel.json'),
    JSON.stringify({
      rateScenarios: { base: { label: 'X', eurPerPd: 700 } },
      segments: [{ id: 'core', label: 'Core', paths: ['src/'], storyPoints: 5 }],
    }),
  )
  const { config, singleSegment } = loadConfig(d)
  assert.equal(singleSegment, false)
  assert.equal(config.rateScenarios.base.eurPerPd, 700)
  assert.equal(config.rateScenarios.low.eurPerPd, 450) // default preserved
  assert.equal(config.segments[0].id, 'core')
  rmSync(d, { recursive: true, force: true })
})

test('scaffoldConfig writes a valid file and refuses to overwrite', () => {
  const d = tmp()
  const p = scaffoldConfig(d)
  assert.ok(existsSync(p))
  assert.doesNotThrow(() => JSON.parse(readFileSync(p, 'utf8')))
  assert.throws(() => scaffoldConfig(d), /already exists/)
  rmSync(d, { recursive: true, force: true })
})
