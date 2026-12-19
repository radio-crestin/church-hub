/** A capture's id: sortable by time, safe as a folder name. */
export function newCaptureId(now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '')
  return `cap-${stamp}-${Math.random().toString(36).slice(2, 6)}`
}
