import type { Database } from 'bun:sqlite'

const MIGRATION_KEY = 'hear_through_codex_without_a_key_v1'

/** v0.1.119's Gemini model where none was chosen. */
const GEMINI_DEFAULT = 'gemini-flash-latest'

/** Which key each service of the hearing setting needs, and the setting that holds it. */
const KEYS: Record<string, { setting: string; field: string }> = {
  gemini: { setting: 'live_translation_settings', field: 'geminiApiKey' },
  openai: { setting: 'live_translation_settings', field: 'openaiApiKey' },
  openrouter: { setting: 'mixing_hearing', field: 'openrouterApiKey' },
}

/**
 * Up to v0.1.119 clips could be heard only through a service with a key,
 * Gemini unless another was chosen. One saved without its key never heard
 * anything: it hears through Codex now, which needs none. So does Gemini as
 * it came, also with a key: turning hearing on saved it, chosen or not, and
 * that key may be there for Live translation alone. A service someone chose
 * that has its key keeps it, and hearing turned off stays off. Where someone
 * had switched Codex itself off, no clip goes to it now: Gemini goes on with
 * its key, and without one hearing is off.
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
  const isAsItCame =
    hearing?.provider === 'gemini' &&
    [undefined, '', GEMINI_DEFAULT].includes(hearing.model as string)
  const isCodexOff = hearing?.codex === false
  const hasKey = !!needs && !!read(needs.setting)?.[needs.field]
  if (hearing && needs && (!hasKey || (isAsItCame && !isCodexOff))) {
    db.run('UPDATE app_settings SET value = ? WHERE key = ?', [
      JSON.stringify({
        ...hearing,
        allowed: hearing.allowed === true && !isCodexOff,
        provider: 'codex',
        model: '',
      }),
      'mixing_hearing',
    ])
  }
  db.run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [MIGRATION_KEY, JSON.stringify({ success: true })],
  )
}
