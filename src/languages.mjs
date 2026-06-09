// Comment-style profiles for language-agnostic SLOC counting.
// line[]  = line-comment markers; block[] = [open, close] pairs.
export const PROFILES = {
  cstyle: { line: ['//'], block: [['/*', '*/']] },
  hash: { line: ['#'], block: [] },
  dash: { line: ['--'], block: [] },
  fallback: { line: [], block: [] },
}

const EXT_PROFILE = {
  ts: 'cstyle', tsx: 'cstyle', js: 'cstyle', jsx: 'cstyle', mjs: 'cstyle', cjs: 'cstyle',
  java: 'cstyle', c: 'cstyle', h: 'cstyle', cpp: 'cstyle', hpp: 'cstyle', cc: 'cstyle',
  cs: 'cstyle', go: 'cstyle', rs: 'cstyle', kt: 'cstyle', kts: 'cstyle', swift: 'cstyle',
  scala: 'cstyle', php: 'cstyle', css: 'cstyle', scss: 'cstyle', less: 'cstyle',
  py: 'hash', rb: 'hash', sh: 'hash', bash: 'hash', zsh: 'hash', yaml: 'hash', yml: 'hash',
  toml: 'hash', r: 'hash', pl: 'hash', ex: 'hash', exs: 'hash',
  sql: 'dash', lua: 'dash', hs: 'dash', bicep: 'dash',
}

export const DEFAULT_EXTENSIONS = Object.keys(EXT_PROFILE)

export const DEFAULT_TEST_PATTERNS = [
  '\\.test\\.', '\\.spec\\.', '^e2e/', '/__tests__/', '_test\\.', 'test_', 'Test\\.',
]

/** Resolve an extension (lowercase, no dot) to a profile; `overrides` is ext->profileName. */
export function profileForExt(ext, overrides = {}) {
  const name = overrides[ext] ?? EXT_PROFILE[ext]
  return PROFILES[name] ?? PROFILES.fallback
}
