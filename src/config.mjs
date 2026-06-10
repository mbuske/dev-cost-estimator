import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULTS } from './defaults.mjs'

function isPlainObject(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v)
}

const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** Deep-merge: plain objects merge recursively; arrays and scalars from `over` replace. */
export function deepMerge(base, over) {
  if (!isPlainObject(over)) return over
  const out = { ...base }
  for (const k of Object.keys(over)) {
    if (PROTO_KEYS.has(k)) continue // drop prototype-polluting keys from untrusted config
    out[k] = isPlainObject(base?.[k]) && isPlainObject(over[k]) ? deepMerge(base[k], over[k]) : over[k]
  }
  return out
}

const SINGLE = { id: 'all', label: 'Whole repo', paths: [''] }

export function loadConfig(targetDir) {
  const p = join(targetDir, '.costmodel.json')
  if (!existsSync(p)) {
    return { config: { ...structuredClone(DEFAULTS), segments: [SINGLE] }, singleSegment: true, usedDefaults: true }
  }
  const raw = JSON.parse(readFileSync(p, 'utf8'))
  const config = deepMerge(structuredClone(DEFAULTS), raw)
  if (!Array.isArray(config.segments) || config.segments.length === 0) {
    config.segments = [SINGLE]
    return { config, singleSegment: true, usedDefaults: false }
  }
  return { config, singleSegment: false, usedDefaults: false }
}

export const TEMPLATE = {
  _README: 'Cost-model config for dev-cost-estimator. All values override built-in defaults. Currency EUR. Set the `ai` block to your real build figures; FP via `functionPoints.counts` or `.extract`, else the FP model is skipped.',
  ai: { estTotalTokensMillions: 0, orchestrationHours: 0, subscriptionEurPerMonth: 180, calendarMonths: 1, calendarWeeks: 4 },
  exclude: ['node_modules/', 'dist/', 'build/', 'vendor/', 'docs/'],
  functionPoints: { counts: { ILF: 0, EI: 0, EQ: 0, EO: 0, EIF: 0 } },
  segments: [
    { id: 'app', label: 'Application', paths: ['src/'], storyPoints: 0 },
    { id: 'server', label: 'Server/API', paths: ['server/'], storyPoints: 0 },
  ],
}

export function scaffoldConfig(targetDir) {
  const p = join(targetDir, '.costmodel.json')
  if (existsSync(p)) throw new Error('.costmodel.json already exists')
  writeFileSync(p, JSON.stringify(TEMPLATE, null, 2) + '\n')
  return p
}
