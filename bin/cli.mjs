#!/usr/bin/env node
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig, scaffoldConfig } from '../src/config.mjs'
import { extractSize } from '../src/sizeExtract.mjs'
import { computeModel } from '../src/costModel.mjs'
import { renderReport } from '../src/report.mjs'

const HELP = `dev-cost-estimator — estimate dev cost of a git repo and compare to AI-assisted cost.

Usage:
  dev-cost-estimator init [--target <dir>]
  dev-cost-estimator [run] [--target <dir>] [--out <dir>] [--json]

Options:
  --target <dir>   target repo (default: current directory)
  --out <dir>      output directory (default: <target>/.costmodel)
  --json           also print results.json to stdout instead of the report
  -h, --help       show this help
  -v, --version    show version
`

function parseArgs(argv) {
  const args = { _: [], target: '.', out: null, json: false, help: false, version: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--target') args.target = argv[++i]
    else if (a === '--out') args.out = argv[++i]
    else if (a === '--json') args.json = true
    else if (a === '--help' || a === '-h') args.help = true
    else if (a === '--version' || a === '-v') args.version = true
    else args._.push(a)
  }
  return args
}

function pkgVersion() {
  const here = dirname(fileURLToPath(import.meta.url))
  return JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')).version
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(HELP)
    return
  }
  if (args.version) {
    process.stdout.write(pkgVersion() + '\n')
    return
  }
  const sub = args._[0]
  if (sub && sub !== 'init' && sub !== 'run') {
    process.stderr.write(`Unknown command: ${sub}\n\n` + HELP)
    process.exit(1)
  }
  const cmd = sub === 'init' ? 'init' : 'run'
  if (cmd === 'init') {
    const p = scaffoldConfig(args.target)
    process.stdout.write(`Wrote ${resolve(p)}\n`)
    return
  }
  const { config, singleSegment } = loadConfig(args.target)
  if (singleSegment) {
    process.stderr.write('Warning: no .costmodel.json (or no segments) — running whole-repo single-segment mode.\n')
  }
  const size = extractSize(args.target, config)
  const results = computeModel(config, size)
  const report = renderReport(results, size, config)
  const outDir = args.out ?? join(args.target, '.costmodel')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'size.json'), JSON.stringify(size, null, 2))
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2))
  writeFileSync(join(outDir, 'REPORT.md'), report)
  process.stdout.write(args.json ? JSON.stringify(results, null, 2) + '\n' : report + '\n')
  process.stderr.write(`\nWrote ${resolve(outDir)}/{size.json, results.json, REPORT.md}\n`)
}

try {
  main()
} catch (e) {
  process.stderr.write(`Error: ${e.message}\n`)
  process.exit(1)
}
