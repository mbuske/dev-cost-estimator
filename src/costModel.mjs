import { cocomoII, fpEffort, slocEffort, storyPointEffort, median } from './estimators.mjs'

export function eurFromPm(pm, pdPerPm, eurPerPd) {
  return pm * pdPerPm * eurPerPd
}

/** Median + min/max over the *present* numeric models only. */
export function triangulate(models) {
  const xs = Object.values(models).filter((v) => typeof v === 'number' && !Number.isNaN(v))
  return { median: median(xs), min: Math.min(...xs), max: Math.max(...xs), models: { ...models } }
}

export function sanityChecks(r) {
  if (r.band) {
    const { low, base, high } = r.band
    if (!(low <= base && base <= high)) throw new Error(`band not ordered: ${low}/${base}/${high}`)
  }
  if (r.pm) {
    const { median: m, min, max } = r.pm
    if (!(min <= m && m <= max)) throw new Error(`median ${m} outside [${min}, ${max}]`)
  }
  return true
}

export function computeModel(config, size) {
  const c = config
  const sumSF = Object.values(c.cocomoII.scaleFactors).reduce((a, b) => a + b, 0)
  const emProduct = Object.values(c.cocomoII.effortMultipliers).reduce((a, b) => a * b, 1)
  const fpAvailable = size.fpInventory.available
  const spToPd = (c.storyPoints && c.storyPoints.spToPersonDays) || 1
  const rate = c.rateScenarios

  function bandFor(medianPm) {
    return {
      low: Math.round(eurFromPm(medianPm, c.pdPerPm, rate.low.eurPerPd)),
      base: Math.round(eurFromPm(medianPm, c.pdPerPm, rate.base.eurPerPd)),
      high: Math.round(eurFromPm(medianPm, c.pdPerPm, rate.high.eurPerPd)),
    }
  }

  function segmentModels(seg, includeTests) {
    const s = size.perSegment[seg.id]
    const sloc = s.slocApp + (includeTests ? s.slocTest : 0)
    const ksloc = sloc / 1000
    const models = {}
    models.cocomo = cocomoII({ ksloc, A: c.cocomoII.A, B: c.cocomoII.B, C: c.cocomoII.C, D: c.cocomoII.D, sumSF, emProduct }).pm
    models.sloc = slocEffort({ sloc, locPerPm: c.slocBenchmark.locPerPm }).pm
    if (fpAvailable) models.fp = fpEffort({ fp: s.fp, hoursPerFp: c.functionPoints.hoursPerFp, pdHours: c.pdHours, pdPerPm: c.pdPerPm }).pm
    if (seg.storyPoints && seg.storyPoints > 0) models.story = storyPointEffort({ storyPoints: seg.storyPoints, spToPersonDays: spToPd, pdPerPm: c.pdPerPm }).pm
    const pm = triangulate(models)
    const band = bandFor(pm.median)
    const r = { id: seg.id, label: seg.label, sloc, ksloc, fp: fpAvailable ? s.fp : null, pm, band }
    sanityChecks(r)
    return r
  }

  function build(includeTests) {
    const segments = c.segments.map((seg) => segmentModels(seg, includeTests))
    const totalMedianPm = segments.reduce((a, p) => a + p.pm.median, 0)
    const totalBand = {
      low: Math.round(eurFromPm(totalMedianPm, c.pdPerPm, rate.low.eurPerPd)),
      base: Math.round(eurFromPm(totalMedianPm, c.pdPerPm, rate.base.eurPerPd)),
      high: Math.round(eurFromPm(totalMedianPm, c.pdPerPm, rate.high.eurPerPd)),
    }
    sanityChecks({ band: totalBand })
    return { segments, totalMedianPm, totalBand }
  }

  const allCode = build(true)
  const appOnly = build(false)

  const a = c.ai
  const totalKsloc = (size.totals.slocApp + size.totals.slocTest) / 1000
  const classicalTdevMonths = cocomoII({ ksloc: totalKsloc, A: c.cocomoII.A, B: c.cocomoII.B, C: c.cocomoII.C, D: c.cocomoII.D, sumSF, emProduct }).tdev
  const speedupX = a.calendarMonths > 0 ? Math.round((classicalTdevMonths / a.calendarMonths) * 10) / 10 : null
  const ai = {
    lensTokenOrchestration: {
      eur: Math.round(a.estTotalTokensMillions * a.eurPerMillionTokensBlended + a.orchestrationHours * a.orchestrationEurPerHour),
      tokensM: a.estTotalTokensMillions, orchestrationHours: a.orchestrationHours,
    },
    lensSubscriptionCalendar: { eur: Math.round(a.subscriptionEurPerMonth * a.calendarMonths), calendarMonths: a.calendarMonths },
    velocity: { calendarWeeks: a.calendarWeeks, calendarMonths: a.calendarMonths, classicalTdevMonths: Math.round(classicalTdevMonths * 10) / 10, speedupX },
  }

  const slocTotal = size.totals.slocApp + size.totals.slocTest
  if (!(slocTotal > 0)) {
    throw new Error(
      'no source code found to estimate (0 SLOC). Check that the target is a git repo with ' +
        'committed source files, that the file extensions are supported, and that your segment ' +
        '`paths` / `include` / `exclude` actually match the code.',
    )
  }
  if (!(allCode.totalBand.base > 0)) throw new Error('classical base cost resolved to 0 (check rateScenarios)')

  const classicalBaseEur = allCode.totalBand.base
  const aiEur = ai.lensTokenOrchestration.eur
  const comparison = {
    classicalBaseEur,
    aiEur,
    savingsEur: classicalBaseEur - aiEur,
    savingsPct: aiEur > 0 ? Math.round((1 - aiEur / classicalBaseEur) * 1000) / 10 : 100,
    eurPerSlocClassical: Math.round(classicalBaseEur / slocTotal),
    eurPerFpClassical: fpAvailable && size.totals.fp > 0 ? Math.round(classicalBaseEur / size.totals.fp) : null,
  }

  return {
    generatedFrom: size.generatedFrom,
    params: { sumSF, emProduct, E: c.cocomoII.B + 0.01 * sumSF, rateScenarios: rate, pdPerPm: c.pdPerPm, fpAvailable },
    allCode, appOnly, ai, comparison,
  }
}
