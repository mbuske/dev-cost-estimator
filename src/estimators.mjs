// Pure estimation functions. All return effort in person-months (pm).

/** COCOMO II Post-Architecture. ksloc = thousands of effective SLOC. */
export function cocomoII({ ksloc, A, B, C, D, sumSF, emProduct }) {
  const E = B + 0.01 * sumSF
  const pm = A * Math.pow(ksloc, E) * emProduct
  const tdev = C * Math.pow(pm, D + 0.2 * (E - B)) // months
  return { pm, tdev, E }
}

/** Function Points -> person-months. */
export function fpEffort({ fp, hoursPerFp, pdHours, pdPerPm }) {
  const hours = fp * hoursPerFp
  return { pm: hours / (pdHours * pdPerPm), hours }
}

/** SLOC / productivity benchmark -> person-months. */
export function slocEffort({ sloc, locPerPm }) {
  return { pm: sloc / locPerPm }
}

/** Story points -> person-months via a person-days calibration. */
export function storyPointEffort({ storyPoints, spToPersonDays, pdPerPm }) {
  const pd = storyPoints * spToPersonDays
  return { pm: pd / pdPerPm, pd }
}

export function median(xs) {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
