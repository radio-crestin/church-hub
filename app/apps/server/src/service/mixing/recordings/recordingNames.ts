/** "2026-10-14T09-28-36_x32": when it started and on what, safe as a folder name. */
export function newRecordingId(on: string, now = new Date()): string {
  const at = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return `${at}_${on.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)}`
}

/** A track's file: "tracks/03 Snare.wav". */
export function trackFileName(index: number, name: string): string {
  const safe =
    name
      .replace(/[^\p{L}\p{N} _+-]/gu, '')
      .trim()
      .slice(0, 40) || `Input ${index}`
  return `tracks/${String(index).padStart(2, '0')} ${safe}.wav`
}

/** A recording's name when none is given: the local date and time, "2026-10-18 15:42". */
export function defaultRecordingName(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`
}
