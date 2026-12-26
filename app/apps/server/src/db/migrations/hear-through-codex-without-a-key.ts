import type { Database } from 'bun:sqlite'

const MIGRATION_KEY = 'hear_through_codex_without_a_key_v1'

/** Which key each service of the hearing setting needs, and the setting that holds it. */
const KEYS: Record<string, { setting: string; field: string }> = {
  gemini: { setting: 'live_translation_settings', field: 'geminiApiKey' },
  openai: { setting: 'live_translation_settings', field: 'openaiApiKey' },
  openrouter: { setting: 'mixing_hearing', field: 'openrouterApiKey' },
}

/**
 * Up to v0.1.119 clips could be heard only through a service with a key,
 * Gemini unless another was chosen. One saved without its key never heard
 * anything: it hears through Codex now, which needs none. A service that has
 * its key keeps it, and hearing turned off stays off.
 */
export function hearThroughCodexWithoutAKey(db: Database): void {
  const has = db.query('SELECT 1 FROM app_settings WHERE key = ?')
  if (has.get(MIGRATION_KEY)) return
  const read = (key: string) => {
    const row = db
      .query<{ value: string }, [string]>(
        'SELECT value FROM app_settings WHERE key = ?',
      )
      .get(key)
    return row ? (JSON.parse(row.value) as Record<string, unknown>) : null
  }
  const hearing = read('mixing_hearing')
  const needs = KEYS[String(hearing?.provider)]
  if (hearing && needs && !read(needs.setting)?.[needs.field]) {
    db.run('UPDATE app_settings SET value = ? WHERE key = ?', [
      JSON.stringify({ ...hearing, provider: 'codex', model: '' }),
      'mixing_hearing',
    ])
  }
  db.run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [MIGRATION_KEY, JSON.stringify({ success: true })],
  )
}
