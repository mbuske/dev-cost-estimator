# Methodology — how `dev-cost-estimator` calculates

This document explains, in depth, the verfahren (methods) and Berechnungsansätze
(calculation approaches) behind the tool: what it measures, every formula it applies, the
default parameters, how the four models are combined, how the AI-assisted comparison is
derived, and — importantly — what the numbers do **not** mean.

The whole pipeline is deterministic and driven by one file, `.costmodel.json`, merged over
built-in defaults (`src/defaults.mjs`). Re-running with unchanged inputs yields identical
output except the git commit stamp.

---

## 1. Philosophy

Software cost estimation is inherently uncertain. Rather than pretend a single number is
"the" cost, this tool deliberately:

1. **Triangulates** four independent estimation models and reports their **median** plus the
   **spread** (min–max). Disagreement between models is information, not noise.
2. Expresses money as a **low/base/high band** across three day-rate scenarios, never a single
   point.
3. Shows **two size variants** — all code (incl. tests) and application-only.
4. States its assumptions as **data** (`.costmodel.json`) so anyone can re-run with their own
   rates, parameters, and calibration.
5. Is explicit about being a **replacement-cost** estimate, not a market valuation, and about
   the AI-assisted figure still assuming a skilled human operator.

The output answers: *"If a classical team rebuilt this codebase from scratch, roughly what
range of effort and money would it take — and how does that compare to what the AI-assisted
build actually cost?"*

---

## 2. Pipeline overview

```
.costmodel.json ─┐
                 ├─► loadConfig ─► extractSize ─► computeModel ─► renderReport ─► REPORT.md
built-in defaults┘     (config)      (size.json)    (results.json)                 + stdout
```

- **loadConfig** (`src/config.mjs`) — deep-merges the target's `.costmodel.json` over the
  defaults. Objects merge recursively; arrays and scalars replace. With no config file, a
  single "whole repo" segment is synthesised (story-point model then disabled).
- **extractSize** (`src/sizeExtract.mjs`) — measures the target git repo into a `size` object.
- **computeModel** (`src/costModel.mjs`) — applies the four models, triangulates, converts to
  €, builds the AI comparison, runs sanity checks.
- **renderReport** (`src/report.mjs`) — formats Markdown.

---

## 3. Measuring size

### 3.1 Effective SLOC (language-agnostic)

Files are enumerated with `git ls-files` (so only tracked files count; build output and
`node_modules` are never seen). Each file's extension selects a **comment-style profile**
(`src/languages.mjs`):

| Profile  | Line comments | Block comments | Example extensions |
|----------|---------------|----------------|--------------------|
| `cstyle` | `//`          | `/* … */`      | ts, js, java, go, rs, c, cpp, cs, kt, swift, php, css |
| `hash`   | `#`           | —              | py, rb, sh, yaml, toml, r, pl, ex |
| `dash`   | `--`          | —              | sql, lua, hs, bicep |
| `fallback` | —           | —              | anything unrecognised (blank-line strip only) |

**Effective SLOC** = lines that remain after trimming whitespace and dropping (a) blank lines,
(b) lines that start with a line-comment marker, and (c) lines inside a block comment.
`config.languages` can remap any extension to a profile (e.g. `{ "vue": "cstyle" }`), which
also adds that extension to the recognised set.

> **Heuristic limits (by design).** Only block comments that *start* a trimmed line are
> detected; an inline trailing comment (`x = 1  // note`) is correctly kept as code, but
> `/* c */ realCode()` on one line is under-counted, and language-embedded constructs
> (Python docstrings, here-docs, JSX) are not specially handled. At estimation precision this
> is acceptable and consistent across runs.

### 3.2 App vs test split

Each file is classed as **test** or **application** code by matching its path against
`config.testPatterns` (defaults: `.test.`, `.spec.`, `^e2e/`, `/__tests__/`, `_test.`,
`test_`, `Test.`). Both totals are tracked so the report can show an all-code estimate and an
application-only estimate.

### 3.3 Segments + pro-rata allocation

`config.segments[]` partitions the codebase into logical units, each `{ id, label, paths[],
storyPoints? }`. A file is assigned to the **first** segment whose `paths` prefix it matches
(first-match-wins). Files matching no segment go to a `shared` bucket, which is then
**allocated pro-rata** to the real segments in proportion to each segment's application-SLOC
share. `include`/`exclude` path-prefix lists filter the file set before assignment.

With no `.costmodel.json`, a single `all` segment captures everything (no per-segment
breakdown, and the story-point model is skipped).

### 3.4 Function-Point inventory

Function Points (FP) are sized using the **IFPUG unadjusted** approach. Five categories are
counted and weighted:

| Category | Meaning                       | Default weight |
|----------|-------------------------------|---------------:|
| ILF      | Internal Logical Files        | 10 |
| EIF      | External Interface Files      |  7 |
| EI       | External Inputs (mutations)   |  4 |
| EO       | External Outputs (exports)    |  5 |
| EQ       | External Inquiries (queries)  |  4 |

Total **UFP** = Σ (categoryCount × weight). Counts come from `config.functionPoints` in one of
three ways:

1. **`counts: { ILF, EI, EQ, EO, EIF }`** — supplied directly (works for any language/stack).
2. **`extract: { … }`** — regex/glob heuristics over the repo. The shipped defaults fit a
   Node/Express/Prisma stack (Prisma `model` blocks → ILF; `router.post|patch|put|delete` →
   EI; `router.get('/path')` → EO if the path matches `export|report|csv|pdf`, else EQ).
3. **neither, or a heuristic that resolves to zero** → the FP model is **skipped** entirely
   (see §5). The total UFP is then distributed to segments by application-SLOC share for the
   models that need a per-segment FP figure.

---

## 4. The four estimation models

All models return **effort in person-months (PM)**. `KSLOC` = effective SLOC ÷ 1000.

### 4.1 COCOMO II (Post-Architecture)

The parametric workhorse (Boehm et al., 2000):

```
E  = B + 0.01 · ΣSF
PM = A · KSLOC^E · ∏EM
```

- `A = 2.94`, `B = 0.91` (defaults).
- **ΣSF** = sum of five scale factors (Precedentedness, Flexibility, Risk resolution, Team
  cohesion, Process maturity). Defaults are the *nominal* ratings summing to **18.97**, giving
  an exponent **E ≈ 1.10** — i.e. mild **diseconomy of scale** (bigger systems cost
  super-linearly more per line).
- **∏EM** = product of effort multipliers (reliability, complexity, tooling, schedule, …).
  Defaults are all `1.0` (nominal) → ∏EM = 1.0. A target can raise complexity (`CPLX`) or
  lower tooling cost (`TOOL`) in its config.

It also computes a development **schedule** (calendar months), used for the speed-up metric:

```
TDEV = C · PM^(D + 0.2 · (E − B)),   C = 3.67,  D = 0.28
```

### 4.2 Function Points

Convert UFP to effort via an industry hours-per-FP rate (ISBSG mid-range, default **9 h/FP**):

```
effort_hours = FP · hoursPerFp
PM           = effort_hours / (pdHours · pdPerPm)
```

### 4.3 SLOC × productivity benchmark

A simple cross-check using an industry lines-per-person-month figure (default **300 LOC/PM**;
the literature spans ~200–600 depending on domain and how tests are counted):

```
PM = SLOC / locPerPm
```

### 4.4 Story-Points / analogy

A bottom-up calibration. Each segment can declare `storyPoints`; the tool converts story
points to effort via a person-days calibration (default **1 SP ≈ 1 person-day**):

```
PM = (storyPoints · spToPersonDays) / pdPerPm
```

This model runs **only** for segments that declare `storyPoints > 0`.

---

## 5. Triangulation (combining the models)

For each segment, the present model PMs are collected into a set and reduced to:

- **median** — the reported central estimate, robust to one wild model,
- **min / max** — the model spread, surfaced in the report.

Crucially, **only models that produced a value participate**. If FP is unavailable (no
counts/extract, or a heuristic that resolved to zero) or a segment has no story points, those
models are simply absent from the median — they are **not** treated as zero. (Counting a
missing model as `0 PM` would drag the median down and silently understate cost; the tool
explicitly avoids that.)

The segment medians are summed to a **total median PM** for each size variant (all-code and
app-only).

> **Honest note on COCOMO + segments.** Because COCOMO's exponent is > 1, summing per-segment
> COCOMO runs yields a *lower* number than one whole-system run (the diseconomy of scale is
> non-linear). The report therefore shows per-segment figures **and** the summed total, and the
> model-spread column makes the COCOMO/SLOC/FP divergence visible rather than hiding it.

---

## 6. Converting effort to money

Effort becomes money through a working-time convention and three day-rate scenarios:

```
€ = PM · pdPerPm · eurPerPd
```

- `pdHours = 8` (hours per person-day), `pdPerPm = 18` (person-days per person-month ≈ 144 h/PM).
- Three scenarios form the **band**:

| Scenario | Default label                | Default €/PD |
|----------|------------------------------|-------------:|
| low      | Nearshore / EU               | 450 |
| base     | DACH internal full-cost      | 650 |
| high     | DACH market / contractor     | 950 |

Every segment and the total are reported at all three rates (low ≤ base ≤ high). All rates,
the working-time convention, and the COCOMO/FP/SLOC parameters are overridable per target.

---

## 7. Actual AI-assisted build cost (3 lenses)

The `ai` block in `.costmodel.json` describes how the codebase was *actually* produced. Three
complementary lenses are reported:

1. **Token/API + orchestration**
   ```
   € = estTotalTokensMillions · eurPerMillionTokensBlended
     + orchestrationHours · orchestrationEurPerHour
   ```
   The most complete figure: model/API spend plus the human hours spent steering and reviewing.

2. **Subscription + calendar**
   ```
   € = subscriptionEurPerMonth · calendarMonths
   ```
   A simple "what did the tooling subscription cost over the build window" view.

3. **Velocity / time-to-market**
   - actual wall-clock (`calendarWeeks` / `calendarMonths`),
   - classical implied schedule from a **whole-system** COCOMO `TDEV` on total all-code KSLOC,
   - **speed-up** = `classicalTdevMonths / calendarMonths`.

> Token totals and orchestration hours are **estimates** — fill them with your best figures.

---

## 8. Comparison metrics

Against the classical **all-code, base-rate** total:

| Metric            | Formula |
|-------------------|---------|
| Savings €         | `classicalBaseEur − aiEur` |
| Savings %         | `(1 − aiEur / classicalBaseEur) · 100` |
| €/SLOC (classical)| `classicalBaseEur / (appSLOC + testSLOC)` |
| €/FP (classical)  | `classicalBaseEur / totalUFP`  (— if FP unavailable) |
| Speed-up ×        | `classicalTdevMonths / calendarMonths` |

The `aiEur` used is the token+orchestration lens (lens 1).

---

## 9. Integrity checks

`computeModel` fails loudly rather than emit nonsense:

- **Band ordering** — every band must satisfy `low ≤ base ≤ high`.
- **Median in spread** — each segment's median must lie within `[min, max]`.
- **Divide-by-zero guards** — the classical base total must be positive and total SLOC > 0;
  €/FP is reported as `—` when FP is unavailable.

A `€/LOC` plausibility cross-check (against an industry band, ~15–40 €/LOC) is a useful manual
sanity test on the output.

---

## 10. Worked example (illustrative)

One segment, `storyPoints = 20`, FP available (UFP = 100), 5 000 application + 3 000 test SLOC.
All-code variant (includeTests) → SLOC = 8 000, KSLOC = 8. Defaults throughout.

| Model      | Computation                                   | PM |
|------------|-----------------------------------------------|---:|
| COCOMO II  | `2.94 · 8^1.0997 · 1.0`                        | ≈ 28.9 |
| Function P.| `100 · 9 / (8 · 18)`                           | 6.25 |
| SLOC bench.| `8000 / 300`                                  | ≈ 26.7 |
| Story pts  | `20 · 1 / 18`                                 | ≈ 1.1 |

Sorted PMs: `[1.1, 6.25, 26.7, 28.9]` → **median ≈ 16.5 PM** (spread 1.1–28.9).

Money (median × 18 PD × €/PD):
- low: `16.5 · 18 · 450 ≈ €133,300`
- base: `16.5 · 18 · 650 ≈ €192,600`
- high: `16.5 · 18 · 950 ≈ €281,500`

The wide model spread (story-points vs COCOMO) is the honest signal that this segment's
story-point calibration and its size-based estimates disagree — worth investigating before
trusting any single figure.

---

## 11. Limitations & honest caveats

- **Heuristics, not audits.** SLOC and FP auto-extraction are approximations; the band and
  model spread are how the tool expresses that uncertainty.
- **FP auto-extraction is stack-specific.** The defaults fit Node/Express/Prisma. For other
  stacks, supply `functionPoints.counts` or accept the FP model being skipped.
- **Replacement cost, not value.** This estimates rebuild effort/cost, not the product's or
  business's market value.
- **The AI figure assumes a skilled operator.** "AI-assisted" does not mean "no humans" —
  architecture, decisions, and review are real costs captured (estimated) in the orchestration
  hours.
- **Parameters are assumptions.** Day rates, COCOMO drivers, hours-per-FP, LOC/PM, and the
  story-point calibration are all defaults you should tune to your context.

---

## 12. References

- B. Boehm et al., *Software Cost Estimation with COCOMO II*, Prentice Hall, 2000.
- IFPUG, *Function Point Counting Practices Manual* (unadjusted UFP weights).
- ISBSG, *Development & Enhancement Repository* (hours-per-FP and productivity benchmarks).

All default parameters live in `src/defaults.mjs` and are overridable per target in
`.costmodel.json`.
