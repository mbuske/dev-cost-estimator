import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PROFILES } from '../src/languages.mjs'
import { effectiveSloc, segmentForPath, extractSize } from '../src/sizeExtract.mjs'

test('effectiveSloc strips blanks + comments per profile', () => {
  assert.equal(effectiveSloc('// h\nconst a = 1\n\n/* b\n c */\nconst b = 2\n', PROFILES.cstyle), 2)
  assert.equal(effectiveSloc('# c\nx = 1\n\ny = 2\n', PROFILES.hash), 2)
  assert.equal(effectiveSloc('-- c\nSELECT 1;\n\nSELECT 2;\n', PROFILES.dash), 2)
  assert.equal(effectiveSloc('anything\n\nmore\n', PROFILES.fallback), 2)
})

test('segmentForPath first-match-wins, else default', () => {
  const segs = [
    { id: 'a', paths: ['src/'] },
    { id: 'b', paths: ['server/'] },
  ]
  assert.equal(segmentForPath('src/x.ts', segs, 'shared'), 'a')
  assert.equal(segmentForPath('server/y.ts', segs, 'shared'), 'b')
  assert.equal(segmentForPath('docs/z.md', segs, 'shared'), 'shared')
})

test('extractSize over a tiny git repo splits app/test by segment', () => {
  const d = mkdtempSync(join(tmpdir(), 'dce-size-'))
  mkdirSync(join(d, 'src'), { recursive: true })
  writeFileSync(join(d, 'src', 'a.ts'), 'const a = 1\nconst b = 2\n')
  writeFileSync(join(d, 'src', 'a.test.ts'), 'test()\n')
  const git = (...args) => execFileSync('git', args, { cwd: d })
  git('init', '-b', 'main')
  git('config', 'user.email', 't@t.test')
  git('config', 'user.name', 'T')
  git('add', '-A')
  git('commit', '-m', 'init')
  const config = {
    exclude: [], languages: {}, testPatterns: ['\\.test\\.'],
    segments: [{ id: 'core', label: 'Core', paths: ['src/'] }],
    functionPoints: { ufpWeights: { EI: 4, EO: 5, EQ: 4, ILF: 10, EIF: 7 } },
  }
  const size = extractSize(d, config)
  assert.equal(size.perSegment.core.slocApp, 2)
  assert.equal(size.perSegment.core.slocTest, 1)
  assert.equal(size.totals.slocApp, 2)
  assert.equal(size.fpInventory.available, false) // no counts/extract -> skipped
  assert.ok(size.generatedFrom.length >= 7)
  rmSync(d, { recursive: true, force: true })
})

test('extractSize: extract pointing at missing files -> FP skipped (available false)', () => {
  const d = mkdtempSync(join(tmpdir(), 'dce-fpx-'))
  mkdirSync(join(d, 'src'), { recursive: true })
  writeFileSync(join(d, 'src', 'a.ts'), 'const a = 1\n')
  const git = (...args) => execFileSync('git', args, { cwd: d })
  git('init', '-b', 'main'); git('config', 'user.email', 't@t.test'); git('config', 'user.name', 'T')
  git('add', '-A'); git('commit', '-m', 'init')
  const config = {
    exclude: [], languages: {}, testPatterns: [],
    segments: [{ id: 'core', label: 'Core', paths: ['src/'] }],
    functionPoints: {
      ufpWeights: { EI: 4, EO: 5, EQ: 4, ILF: 10, EIF: 7 },
      extract: { ilf: { file: 'prisma/schema.prisma', pattern: '^model' }, routes: { glob: 'server/routes/.*' } },
    },
  }
  const size = extractSize(d, config)
  assert.equal(size.fpInventory.available, false)
  rmSync(d, { recursive: true, force: true })
})

test('extractSize: include filter keeps only matching prefixes', () => {
  const d = mkdtempSync(join(tmpdir(), 'dce-inc-'))
  mkdirSync(join(d, 'src'), { recursive: true })
  mkdirSync(join(d, 'other'), { recursive: true })
  writeFileSync(join(d, 'src', 'a.ts'), 'const a = 1\nconst b = 2\n')
  writeFileSync(join(d, 'other', 'b.ts'), 'const c = 3\nconst d = 4\nconst e = 5\n')
  const git = (...args) => execFileSync('git', args, { cwd: d })
  git('init', '-b', 'main'); git('config', 'user.email', 't@t.test'); git('config', 'user.name', 'T')
  git('add', '-A'); git('commit', '-m', 'init')
  const config = {
    exclude: [], include: ['src/'], languages: {}, testPatterns: [],
    segments: [{ id: 'core', label: 'Core', paths: ['src/'] }],
    functionPoints: { ufpWeights: { EI: 4, EO: 5, EQ: 4, ILF: 10, EIF: 7 } },
  }
  const size = extractSize(d, config)
  assert.equal(size.totals.slocApp, 2) // only src/a.ts counted, other/ excluded by include
  rmSync(d, { recursive: true, force: true })
})
