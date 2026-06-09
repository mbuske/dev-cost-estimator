const eur = (n) => '€' + Math.round(n).toLocaleString('de-DE')
const pm = (n) => (typeof n === 'number' ? n.toFixed(1) : '—')

function segmentTable(variant, fpAvailable) {
  const head =
    '| Segment | SLOC | FP | COCOMO PM | FP PM | SLOC PM | Story PM | **Median PM** | € low | € base | € high |\n' +
    '|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|\n'
  const rows = variant.segments
    .map((p) => {
      const m = p.pm.models
      return `| ${p.label} | ${p.sloc.toLocaleString()} | ${p.fp ?? '—'} | ${pm(m.cocomo)} | ${pm(m.fp)} | ${pm(m.sloc)} | ${pm(m.story)} | **${pm(p.pm.median)}** | ${eur(p.band.low)} | ${eur(p.band.base)} | ${eur(p.band.high)} |`
    })
    .join('\n')
  const tot = `| **Total** | | | | | | | **${pm(variant.totalMedianPm)}** | ${eur(variant.totalBand.low)} | ${eur(variant.totalBand.base)} | ${eur(variant.totalBand.high)} |`
  return head + rows + '\n' + tot
}

export function renderReport(r, size, config) {
  const fpNote = r.params.fpAvailable ? '' : '\n> FP model: skipped (no `functionPoints.counts`/`.extract`). Triangulation runs over the remaining models.\n'
  return `# Development-Cost Evaluation

> Generated from \`${r.generatedFrom}\`. Figures derive from \`.costmodel.json\` + built-in defaults. Currency ${config.currency}.
> COCOMO II exponent E = ${r.params.E.toFixed(3)} (ΣSF ${r.params.sumSF.toFixed(2)}, ∏EM ${r.params.emProduct.toFixed(3)}).
${fpNote}
## Classical estimate — all code (incl. tests)

${segmentTable(r.allCode, r.params.fpAvailable)}

(total SLOC ${(size.totals.slocApp + size.totals.slocTest).toLocaleString()}${r.params.fpAvailable ? `, FP ${size.totals.fp}` : ''})

## Classical estimate — application code only (tests excluded)

${segmentTable(r.appOnly, r.params.fpAvailable)}

## € rate band

| Scenario | €/PD |
|---|--:|
| low — ${config.rateScenarios.low.label} | ${config.rateScenarios.low.eurPerPd} |
| base — ${config.rateScenarios.base.label} | ${config.rateScenarios.base.eurPerPd} |
| high — ${config.rateScenarios.high.label} | ${config.rateScenarios.high.eurPerPd} |

PD = ${config.pdHours} h; PM = ${config.pdPerPm} PD.

## Actual AI-assisted build cost (3 lenses)

- **Token/API + orchestration:** ${eur(r.ai.lensTokenOrchestration.eur)} (~${r.ai.lensTokenOrchestration.tokensM} M tokens + ${r.ai.lensTokenOrchestration.orchestrationHours} orchestration h). *Estimate.*
- **Subscription + calendar:** ${eur(r.ai.lensSubscriptionCalendar.eur)} over ${r.ai.lensSubscriptionCalendar.calendarMonths} months.
- **Velocity / time-to-market:** ~${r.ai.velocity.calendarWeeks} calendar weeks (~${r.ai.velocity.calendarMonths} months) vs a classical implied schedule of ~${r.ai.velocity.classicalTdevMonths} months (whole-system COCOMO II TDEV) → ~${r.ai.velocity.speedupX}× faster to market.

## Comparison (vs classical all-code, base rate)

| Metric | Value |
|---|--:|
| Classical (base) | ${eur(r.comparison.classicalBaseEur)} |
| AI-assisted (token+orchestration) | ${eur(r.comparison.aiEur)} |
| **Savings** | ${eur(r.comparison.savingsEur)} (${r.comparison.savingsPct}%) |
| €/SLOC (classical) | ${eur(r.comparison.eurPerSlocClassical)} |
| €/FP (classical) | ${r.comparison.eurPerFpClassical != null ? eur(r.comparison.eurPerFpClassical) : '—'} |

## Caveats

- AI token total + orchestration hours are **estimates** (\`.costmodel.json\` → \`ai\`); tune them.
- SLOC is heuristic (comment edge cases per language); FP auto-heuristic is reliable only for known stacks (else \`counts\` or skip).
- Segment attribution of SLOC/FP carries documented uncertainty; unmatched code is allocated pro-rata by app-SLOC share.
- Measures **development replacement cost**, not product/business value. The AI-assisted figure still assumes a skilled operator.
- Estimation models are ranges, not exact truth — hence the model spread + rate band.
`
}
