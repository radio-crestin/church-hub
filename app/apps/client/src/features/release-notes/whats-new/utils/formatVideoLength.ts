/** A video's length as a player writes it: 72 → "1:12". */
export function formatVideoLength(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
