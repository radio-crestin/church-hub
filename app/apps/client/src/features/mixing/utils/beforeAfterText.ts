/** "−3.0 → −5.0 dB": a unit both values share is said once; without a value before, the new one alone. */
export function beforeAfterText(before: string, after: string): string {
  if (!before) return after
  const unit = / \S+$/.exec(after)?.[0]
  const isNumber = /^[-−+]?[\d.,]+ \S+$/.test(before)
  const from =
    unit && isNumber && before.endsWith(unit)
      ? before.slice(0, -unit.length)
      : before
  return `${from} → ${after}`
}
