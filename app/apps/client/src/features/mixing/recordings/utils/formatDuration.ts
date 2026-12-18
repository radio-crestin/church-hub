/** A length or a position as a clock: "1:02:03", "4:05"; with `tenths`, "4:05.6". */
export function formatDuration(ms: number, tenths = false): string {
  const safe = Math.max(0, ms)
  const totalSeconds = Math.floor(safe / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  const clock =
    hours > 0
      ? `${hours}:${pad(minutes)}:${pad(seconds)}`
      : `${minutes}:${pad(seconds)}`
  return tenths ? `${clock}.${Math.floor((safe % 1000) / 100)}` : clock
}
