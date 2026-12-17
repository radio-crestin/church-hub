import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import type { HistoryEntry } from './types'

/** A workspace's history folders, newest first. */
export function listHistory(workspace: string, limit = 50): HistoryEntry[] {
  const root = join(workspace, 'history')
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(0, limit)
    .map((entry) => {
      const dir = join(root, entry.name)
      const dated = /^(\d{4}-\d{2}-\d{2}) (\d{2})(\d{2})/.exec(entry.name)
      const at = dated
        ? `${dated[1]}T${dated[2]}:${dated[3]}`
        : statSync(dir).mtime.toISOString()
      return { name: entry.name, dir, at, files: readdirSync(dir) }
    })
}
