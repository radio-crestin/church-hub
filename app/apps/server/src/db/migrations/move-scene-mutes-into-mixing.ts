import type { Database } from 'bun:sqlite'

function log(level: 'info' | 'warning', message: string) {
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[move-scene-mutes-into-mixing:${level}] ${message}`)
}

interface OldSceneRule {
  obs_scene_name: string
  mixer_channel_actions: string
}

interface OldMixerConfig {
  host: string
  port: number
  is_enabled: number
}

const tableExists = (db: Database, table: string) =>
  Boolean(
    db
      .query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table),
  )

const hasColumn = (db: Database, table: string, column: string) =>
  db
    .query<{ name: string }, []>(`PRAGMA table_info(${table})`)
    .all()
    .some((col) => col.name === column)

/**
 * A scene's old mute/unmute lists as channel `on` values. The old handler
 * unmuted first, then muted: a channel in both lists ended up muted.
 */
export function sceneMuteValues(json: string) {
  let actions: { mute?: unknown; unmute?: unknown }
  try {
    actions = JSON.parse(json)
  } catch {
    log('warning', `Skipping unreadable mixer actions: ${json}`)
    return []
  }
  const on = new Map<number, boolean>()
  const mark = (channels: unknown, value: boolean) => {
    if (!Array.isArray(channels)) return
    for (const channel of channels) {
      const number = Number.parseInt(String(channel), 10)
      if (Number.isInteger(number) && number >= 1) on.set(number, value)
    }
  }
  mark(actions.unmute, true)
  mark(actions.mute, false)
  return [...on].map(([number, value]) => ({
    target: { kind: 'channel', number },
    param: 'on',
    value,
  }))
}

function moveSceneRules(db: Database): number {
  if (!hasColumn(db, 'obs_scenes', 'mixer_channel_actions')) return 0
  const scenes = db
    .query<OldSceneRule, []>(
      'SELECT obs_scene_name, mixer_channel_actions FROM obs_scenes',
    )
    .all()
  let moved = 0
  for (const scene of scenes) {
    const values = sceneMuteValues(scene.mixer_channel_actions)
    if (values.length === 0) continue
    db.run(
      `INSERT INTO mix_layers (scope, key, mix_values, updated_at)
        VALUES ('scene', ?, ?, ?) ON CONFLICT (scope, key) DO NOTHING`,
      [scene.obs_scene_name, JSON.stringify(values), Date.now()],
    )
    moved += 1
  }
  db.run('ALTER TABLE obs_scenes DROP COLUMN mixer_channel_actions')
  return moved
}

/** The old mixer's address becomes Mixing's console, when it was switched on and Mixing has none yet. */
function moveConnection(db: Database): void {
  const config = db
    .query<OldMixerConfig, []>(
      'SELECT host, port, is_enabled FROM mixer_config LIMIT 1',
    )
    .get()
  if (!config?.is_enabled) return
  const kind = config.port === 10023 ? 'x32' : 'xair'
  db.run(
    `INSERT INTO app_settings (key, value, created_at, updated_at)
      VALUES ('mixing_console', ?, unixepoch(), unixepoch())
      ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ kind, host: config.host, port: config.port })],
  )
  log('info', `Moved the mixer at ${config.host}:${config.port} into Mixing`)
}

/**
 * The livestream's old mixer rules move into Mixing (once: the old tables
 * are dropped after): each OBS scene's channel mute/unmute lists become
 * that scene's override, with the same channels and the same `mix/on`
 * states, and the old mixer's address, when it was on, becomes Mixing's
 * console. Run after add_mix_layers.
 */
export function moveSceneMutesIntoMixing(db: Database): void {
  if (!tableExists(db, 'mixer_config')) return
  db.transaction(() => {
    const moved = moveSceneRules(db)
    moveConnection(db)
    db.run('DROP TABLE IF EXISTS mixer_channels')
    db.run('DROP TABLE mixer_config')
    log('info', `Moved ${moved} OBS scene mixer rule(s) into Mixing`)
  })()
}
