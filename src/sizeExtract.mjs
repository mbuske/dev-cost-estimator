import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { profileForExt, DEFAULT_EXTENSIONS } from './languages.mjs'

/**
 * Count non-blank, non-comment lines using a comment-style profile.
 * Heuristic: only block comments that START a (trimmed) line are detected; inline
 * trailing comments are kept as code, and embedded languages are not special-cased.
 */
export function effectiveSloc(src, profile) {
  const lineMarks = profile.line || []
  const blocks = profile.block || []
  let count = 0
  let inBlock = false
  let closer = null
  for (const raw of src.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (inBlock) {
      if (line.includes(closer)) inBlock = false
      continue
    }
    let started = false
    for (const [open, close] of blocks) {
      if (line.startsWith(open)) {
        if (!line.includes(close)) {
          inBlock = true
          closer = close
        }
        started = true
        break
      }
    }
    if (started) continue
    if (lineMarks.some((m) => line.startsWith(m))) continue
    count++
  }
  return count
}

export function segmentForPath(path, segments, dflt = 'shared') {
  for (const s of segments) for (const pre of s.paths || []) if (path.startsWith(pre)) return s.id
  return dflt
}

function extOf(p) {
  const m = p.match(/\.([A-Za-z0-9]+)$/)
  return m ? m[1].toLowerCase() : ''
}

function gitLines(cmd, cwd) {
  return execSync(cmd, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
    .split('\n')
    .filter(Boolean)
}

function runExtract(targetDir, ex) {
  let ILF = 0
  if (ex.ilf && ex.ilf.file && ex.ilf.pattern) {
    try {
      const s = readFileSync(join(targetDir, ex.ilf.file), 'utf8')
      ILF = (s.match(new RegExp(ex.ilf.pattern, 'gm')) || []).length
    } catch {
      /* file absent -> 0 */
    }
  }
  let EI = 0, EQ = 0, EO = 0
  if (ex.routes && ex.routes.glob) {
    const files = gitLines('git ls-files', targetDir).filter((f) => new RegExp(ex.routes.glob).test(f))
    for (const f of files) {
      let s
      try {
        s = readFileSync(join(targetDir, f), 'utf8')
      } catch {
        continue
      }
      if (ex.routes.ei) EI += (s.match(new RegExp(ex.routes.ei, 'g')) || []).length
      if (ex.routes.get) {
        const gets = s.match(new RegExp(ex.routes.get, 'g')) || []
        for (const g of gets) {
          if (ex.routes.eo && new RegExp(ex.routes.eo, 'i').test(g)) EO++
          else EQ++
        }
      }
    }
  }
  return { ILF, EI, EQ, EO, EIF: ex.eif || 0 }
}

function fpInventory(targetDir, config) {
  const fpCfg = config.functionPoints || {}
  const w = fpCfg.ufpWeights || { EI: 4, EO: 5, EQ: 4, ILF: 10, EIF: 7 }
  let counts = null
  if (fpCfg.counts) counts = fpCfg.counts
  else if (fpCfg.extract) counts = runExtract(targetDir, fpCfg.extract)
  if (!counts) return { available: false, counts: null, totalUfp: 0 }
  const totalUfp =
    (counts.EI || 0) * w.EI + (counts.EO || 0) * w.EO + (counts.EQ || 0) * w.EQ +
    (counts.ILF || 0) * w.ILF + (counts.EIF || 0) * w.EIF
  const available = totalUfp > 0
  return { available, counts: available ? counts : null, totalUfp: available ? totalUfp : 0 }
}

export function extractSize(targetDir, config) {
  let files
  try {
    files = gitLines('git ls-files', targetDir)
  } catch {
    throw new Error(`target is not a git repository (git ls-files failed): ${targetDir}`)
  }
  const exts = new Set([...DEFAULT_EXTENSIONS, ...Object.keys(config.languages || {})])
  const testRes = (config.testPatterns || []).map((p) => new RegExp(p))
  const exclude = config.exclude || []
  const include = config.include || []
  const segs = config.segments

  const perSeg = {}
  for (const s of segs) perSeg[s.id] = { slocApp: 0, slocTest: 0 }
  perSeg.shared = { slocApp: 0, slocTest: 0 }

  for (const f of files) {
    if (exclude.some((e) => f.startsWith(e))) continue
    if (include.length && !include.some((i) => f.startsWith(i))) continue
    const ext = extOf(f)
    if (!exts.has(ext)) continue
    let src
    try {
      src = readFileSync(join(targetDir, f), 'utf8')
    } catch {
      continue
    }
    const sloc = effectiveSloc(src, profileForExt(ext, config.languages))
    const id = segmentForPath(f, segs, 'shared')
    const bucket = perSeg[id] ?? perSeg.shared
    if (testRes.some((re) => re.test(f))) bucket.slocTest += sloc
    else bucket.slocApp += sloc
  }

  // pro-rata allocate `shared` across real segments by app-SLOC share
  const ids = segs.map((s) => s.id)
  const appTotal = ids.reduce((a, id) => a + perSeg[id].slocApp, 0) || 1
  for (const id of ids) {
    const share = perSeg[id].slocApp / appTotal
    perSeg[id].slocApp += Math.round(perSeg.shared.slocApp * share)
    perSeg[id].slocTest += Math.round(perSeg.shared.slocTest * share)
  }

  const fp = fpInventory(targetDir, config)
  const denom = appTotal + perSeg.shared.slocApp
  const perSegment = {}
  for (const s of segs) {
    const fpShare = fp.available ? Math.round(fp.totalUfp * (perSeg[s.id].slocApp / denom)) : 0
    perSegment[s.id] = { slocApp: perSeg[s.id].slocApp, slocTest: perSeg[s.id].slocTest, fp: fpShare }
  }

  let generatedFrom = 'unknown'
  try {
    generatedFrom = execSync('git rev-parse HEAD', { cwd: targetDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    /* no commits yet */
  }

  return {
    generatedFrom,
    perSegment,
    fpInventory: fp,
    totals: {
      slocApp: ids.reduce((a, id) => a + perSegment[id].slocApp, 0),
      slocTest: ids.reduce((a, id) => a + perSegment[id].slocTest, 0),
      fp: fp.totalUfp,
    },
  }
}
