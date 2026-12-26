/** "−3.0 → −5.0 dB": a unit both values share is said once. */
export function beforeAfterText(before: string, after: string): string {
  const unit = / \S+$/.exec(after)?.[0]
  const isNumber = /^[-−+]?[\d.,]+ \S+$/.test(before)
  const from =
    unit && isNumber && before.endsWith(unit)
      ? before.slice(0, -unit.length)
      : before
  return `${from} → ${after}`
}
