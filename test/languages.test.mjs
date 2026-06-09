import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profileForExt, PROFILES, DEFAULT_EXTENSIONS, DEFAULT_TEST_PATTERNS } from '../src/languages.mjs'

test('profileForExt resolves known extensions to profiles', () => {
  assert.equal(profileForExt('ts'), PROFILES.cstyle)
  assert.equal(profileForExt('py'), PROFILES.hash)
  assert.equal(profileForExt('sql'), PROFILES.dash)
})

test('profileForExt falls back for unknown extensions', () => {
  assert.equal(profileForExt('xyz'), PROFILES.fallback)
})

test('profileForExt honours config overrides', () => {
  assert.equal(profileForExt('ts', { ts: 'hash' }), PROFILES.hash)
})

test('defaults expose a recognised extension set and test patterns', () => {
  assert.ok(DEFAULT_EXTENSIONS.includes('ts') && DEFAULT_EXTENSIONS.includes('py'))
  assert.ok(DEFAULT_TEST_PATTERNS.length > 0)
})
