import type { Database } from 'bun:sqlite'

interface MixLayerRow {
  scope: 'default' | 'scene' | 'song'
  key: string
  mix_values: string
  updated_at: number
}

const PAUSED_KEY = 'automations_paused'
const OLD_PAUSE_KEY = 'mixing_following'

function hasMixLayers(db: Database): boolean {
  return Boolean(
    db
      .query(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'mix_layers'",
      )
      .get(),
  )
}

/** The scenes or songs a layer applied for, as an automation names them. */
function triggerKeys({ scope, key }: MixLayerRow): string {
  if (scope === 'default') return '[]'
  return JSON.stringify([scope === 'song' ? Number(key) : key])
}

/**
 * The mixer's following, paused by its operator, becomes the mixer
 * automations' pause. So does a value that can't be read (the settings API
 * took any text for it): the mixes moved nothing with it, and an update never
 * fails to start over it.
 */
function movePause(db: Database): void {
  const old = db
    .query<{ following: number | null }, [string]>(
      `SELECT CASE WHEN json_valid(value)
          THEN json_extract(value, '$.following') END AS following
        FROM app_settings WHERE key = ?`,
    )
    .get(OLD_PAUSE_KEY)
  if (!old) return
  if (!old.following) {
    db.run(
      `INSERT INTO app_settings (key, value, created_at, updated_at)
        VALUES (?, ?, unixepoch(), unixepoch()) ON CONFLICT (key) DO NOTHING`,
      [PAUSED_KEY, JSON.stringify(['mixer'])],
    )
  }
  db.run('DELETE FROM app_settings WHERE key = ?', [OLD_PAUSE_KEY])
}

/**
 * What a church set in Mixer › Slujbă becomes automations that do the same,
 * on the mixer that is connected: the default mix one that always applies,
 * each scene's and song's mix one for that scene or song. All switched on, as
 * they were; a pause stays a pause. Once: the old table is dropped after.
 */
export function moveMixLayersIntoAutomations(db: Database): void {
  if (!hasMixLayers(db)) return
  db.transaction(() => {
    const layers = db
      .query<MixLayerRow, []>(
        'SELECT scope, key, mix_values, updated_at FROM mix_layers ORDER BY scope, key',
      )
      .all()
    for (const layer of layers) {
      db.run(
        `INSERT INTO mixer_automations
          (trigger_kind, trigger_keys, mix_values, at_end, is_enabled, created_at, updated_at)
          VALUES (?, ?, ?, 'restore', 1, ?, ?)`,
        [
          layer.scope === 'default' ? 'always' : layer.scope,
          triggerKeys(layer),
          layer.mix_values,
          layer.updated_at,
          layer.updated_at,
        ],
      )
    }
    movePause(db)
    db.run('DROP TABLE mix_layers')
    if (layers.length > 0) {
      // biome-ignore lint/suspicious/noConsole: migration logging
      console.log(
        `[move-mix-layers-into-automations] Moved ${layers.length} mix(es) into Automations`,
      )
    }
  })()
}
