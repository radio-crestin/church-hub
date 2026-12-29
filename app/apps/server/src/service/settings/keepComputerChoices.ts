import type { Database } from 'bun:sqlite'

/**
 * What an administrator chose for this computer itself: whether other
 * devices reach its terminals, whether agents install Python and Rust, what
 * agents may do without asking, whether and where clips of sound go to
 * be heard, whether effects may be plug-ins (with their folders and the sound
 * card they play through). Each has its own route, with its own check.
 */
const COMPUTER_CHOICES = [
  'mixing_terminals',
  'mixing_analysis',
  'mixing_agent_permissions',
  'mixing_hearing',
  'mixing_hostfx',
]

/**
 * Reads this computer's choices before another database takes the place of
 * its own; the returned function writes them into the new one. A backup from
 * before one was turned off would otherwise turn it on again, from any device
 * that may restore it. One never made here comes from the backup.
 */
export function keepComputerChoices(db: Database): (next: Database) => void {
  const made = db
    .query<{ key: string; value: string }, string[]>(
      `SELECT key, value FROM app_settings WHERE key IN (${COMPUTER_CHOICES.map(() => '?').join(', ')})`,
    )
    .all(...COMPUTER_CHOICES)
  return (next) =>
    next.transaction(() => {
      for (const { key, value } of made) {
        next.run(
          `INSERT INTO app_settings (key, value) VALUES (?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = unixepoch()`,
          [key, value],
        )
      }
    })()
}
