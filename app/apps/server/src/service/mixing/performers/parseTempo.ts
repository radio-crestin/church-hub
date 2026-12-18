/** A song's tempo text ("72", "72 bpm", "♩= 120") as beats per minute, or null when it holds none in 30-300. */
export function parseTempo(tempo: string | null): number | null {
  const bpm = Number(/\d+(?:\.\d+)?/.exec(tempo ?? '')?.[0])
  return bpm >= 30 && bpm <= 300 ? Math.round(bpm) : null
}
