import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'cli.mjs')

function gitRepo() {
  const d = mkdtempSync(join(tmpdir(), 'dce-cli-'))
  mkdirSync(join(d, 'src'), { recursive: true })
  writeFileSync(join(d, 'src', 'a.ts'), 'const a = 1\nconst b = 2\nconst c = 3\n')
  const git = (...a) => execFileSync('git', a, { cwd: d })
  git('init', '-b', 'main')
  git('config', 'user.email', 't@t.test')
  git('config', 'user.name', 'T')
  git('add', '-A')
  git('commit', '-m', 'init')
  return d
}

test('cli run writes artifacts + prints a report', () => {
  const d = gitRepo()
  const out = execFileSync('node', [CLI, 'run', '--target', d], { encoding: 'utf8' })
  assert.match(out, /# Development-Cost Evaluation/)
  assert.ok(existsSync(join(d, '.costmodel', 'REPORT.md')))
  assert.ok(existsSync(join(d, '.costmodel', 'results.json')))
  assert.ok(existsSync(join(d, '.costmodel', 'size.json')))
  rmSync(d, { recursive: true, force: true })
})

test('cli init scaffolds a config', () => {
  const d = gitRepo()
  execFileSync('node', [CLI, 'init', '--target', d], { encoding: 'utf8' })
  assert.ok(existsSync(join(d, '.costmodel.json')))
  assert.doesNotThrow(() => JSON.parse(readFileSync(join(d, '.costmodel.json'), 'utf8')))
  rmSync(d, { recursive: true, force: true })
})

test('cli errors on a non-git target', () => {
  const d = mkdtempSync(join(tmpdir(), 'dce-nogit-'))
  assert.throws(() => execFileSync('node', [CLI, 'run', '--target', d], { encoding: 'utf8', stdio: 'pipe' }))
  rmSync(d, { recursive: true, force: true })
})

test('cli errors on an unknown command', () => {
  const d = gitRepo()
  assert.throws(() => execFileSync('node', [CLI, 'bogus', '--target', d], { encoding: 'utf8', stdio: 'pipe' }))
  rmSync(d, { recursive: true, force: true })
})
