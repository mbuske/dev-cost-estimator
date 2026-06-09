// Generic, project-independent default parameters. A target's .costmodel.json
// deep-merges over this. `segments` is intentionally absent (supplied per target).
export const DEFAULTS = {
  currency: 'EUR',
  pdHours: 8,
  pdPerPm: 18,
  rateScenarios: {
    low: { label: 'Nearshore / EU', eurPerPd: 450 },
    base: { label: 'DACH internal full-cost', eurPerPd: 650 },
    high: { label: 'DACH market / contractor', eurPerPd: 950 },
  },
  cocomoII: {
    A: 2.94, B: 0.91, C: 3.67, D: 0.28,
    scaleFactors: { PREC: 3.72, FLEX: 3.04, RESL: 4.24, TEAM: 3.29, PMAT: 4.68 },
    effortMultipliers: { RELY: 1.0, CPLX: 1.0, DOCU: 1.0, TIME: 1.0, TOOL: 1.0, SCED: 1.0 },
  },
  functionPoints: {
    hoursPerFp: 9,
    ufpWeights: { EI: 4, EO: 5, EQ: 4, ILF: 10, EIF: 7 },
    // no `counts` / `extract` by default -> FP model skipped unless a target provides one
  },
  slocBenchmark: { locPerPm: 300, eurPerLocCrossCheck: 25 },
  storyPoints: { spToPersonDays: 1 },
  ai: {
    estTotalTokensMillions: 0,
    eurPerMillionTokensBlended: 9,
    orchestrationHours: 0,
    orchestrationEurPerHour: 90,
    subscriptionEurPerMonth: 180,
    calendarMonths: 1,
    calendarWeeks: 4,
    pdHours: 8,
  },
  exclude: ['node_modules/', 'dist/', 'build/', 'vendor/'],
  testPatterns: ['\\.test\\.', '\\.spec\\.', '^e2e/', '/__tests__/', '_test\\.', 'test_', 'Test\\.'],
  languages: {},
}
