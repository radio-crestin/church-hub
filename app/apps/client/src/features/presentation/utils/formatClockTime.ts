/** A clock's text, in 24 hours: 19:15, or 19:15:30 with its seconds. */
export function formatClockTime(time: Date, showSeconds = false): string {
  return showSeconds
    ? time.toLocaleTimeString('ro-RO', { hour12: false })
    : time.toLocaleTimeString('ro-RO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
}
