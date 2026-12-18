/** A channel's meter and analyser path: "ch/13". */
export function micStrip(channel: number): string {
  return `ch/${String(channel).padStart(2, '0')}`
}
