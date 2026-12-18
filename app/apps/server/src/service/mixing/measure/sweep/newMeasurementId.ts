/** A new measurement's id: its start time and kind, `20261218-1430-sweep`. */
export function newMeasurementId(kind: string, date = new Date()): string {
  const stamp = date
    .toISOString()
    .slice(0, 16)
    .replace(/[-:T]/g, '')
    .replace(/^(\d{8})/, '$1-')
  return `${stamp}-${kind}`
}
