import { type Dirent, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SEARCH_DEPTH = 5
const MAX_ENTRIES = 50_000
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'Backup',
  'Backups',
  '.Trash',
])

/**
 * Files under some folders by lower-case name, walked once, on first use: where a moved session's audio files are
 * now. Hidden folders and symlinked folders are not followed (a link loop can't trap it).
 */
export class FileIndex {
  private byName = new Map<string, string[]>()
  private walked = new Set<string>()
  private entries = 0

  constructor(private dirs: string[]) {}

  find(name: string): string | undefined {
    for (const dir of this.dirs) this.walk(dir, 0)
    return this.byName.get(name.toLowerCase())?.[0]
  }

  private walk(dir: string, depth: number): void {
    const resolved = resolve(dir)
    if (
      this.walked.has(resolved) ||
      depth > SEARCH_DEPTH ||
      this.entries > MAX_ENTRIES
    ) {
      return
    }
    this.walked.add(resolved)
    let list: Dirent[]
    try {
      list = readdirSync(resolved, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of list) {
      this.entries++
      const full = join(resolved, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          this.walk(full, depth + 1)
        }
      } else if (entry.isFile()) {
        const key = entry.name.toLowerCase()
        const known = this.byName.get(key)
        if (known) known.push(full)
        else this.byName.set(key, [full])
      }
    }
  }
}
