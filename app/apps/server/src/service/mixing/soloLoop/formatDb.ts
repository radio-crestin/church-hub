/** "+1.5 dB", "-6 dB". */
export function formatDb(db: number): string {
  return `${db >= 0 ? '+' : ''}${Math.round(db * 10) / 10} dB`
}
