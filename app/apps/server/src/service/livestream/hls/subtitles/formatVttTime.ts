const pad = (value: number, length = 2) => String(value).padStart(length, '0')

/** Seconds as a WebVTT timestamp: `01:02:03.456`. */
export function formatVttTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const hours = Math.floor(ms / 3_600_000)
  const minutes = Math.floor(ms / 60_000) % 60
  const secs = Math.floor(ms / 1000) % 60
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${pad(ms % 1000, 3)}`
}
