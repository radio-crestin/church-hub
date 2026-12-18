/** A level in dB with its sign: "+3.5 dB", "-6 dB", "0 dB". */
export function dbText(db: number): string {
  const rounded = Number(db.toFixed(1))
  return `${rounded > 0 ? '+' : ''}${rounded} dB`
}
