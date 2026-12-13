const STEPS: Record<string, number> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageUp: 6,
  PageDown: -6,
}

/** How far a key moves a fader, in dB (Shift for a tenth), or to the bottom or top; null for other keys. */
export function keyStepDb(
  key: string,
  fine: boolean,
): number | 'bottom' | 'top' | null {
  if (key === 'Home') return 'bottom'
  if (key === 'End') return 'top'
  const step = STEPS[key]
  if (step === undefined) return null
  return fine && Math.abs(step) === 1 ? step / 10 : step
}
