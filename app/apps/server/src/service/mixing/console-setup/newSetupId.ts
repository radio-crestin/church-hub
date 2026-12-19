import { randomUUID } from 'node:crypto'

/** "setup-20261218-143005-1a2b": sortable by when it was planned. */
export function newSetupId(now = new Date()): string {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .slice(0, 15)
  return `setup-${stamp}-${randomUUID().slice(0, 4)}`
}
