import { runOnce } from './runOnce'
import type { Database } from 'bun:sqlite'
import {
  OLD_SOUNDS_KEY,
  type OldSounds,
} from '../../service/mixing/obs/owner/oldSounds'
import { getDatabaseId } from '../../utils/databaseId'
import { isInstalledApp } from '../../utils/paths'

const rows = (db: Database, where: string) =>
  db
    .query<{ value: string }, []>(
      `SELECT value FROM app_settings WHERE ${where}`,
    )
    .all()
    .map(({ value }) => JSON.parse(value))

/**
 * Up to v0.1.122 the sounds Church Hub made in OBS had no mark of whose they
 * are (CH-451). The installed app, updated where its data always was, notes
 * which are its own, so it goes on with them. One run from another folder
 * (a trial version, a copy of the church's data) can't know, and claims none.
 */
export function rememberOldObsSounds(db: Database): void {
  runOnce(db, 'remember_old_obs_sounds_v1', () => {
    if (!isInstalledApp()) return
    const mixes: { config?: { output?: { port?: number } } }[] = rows(
      db,
      "key = 'mixing_broadcast' OR key LIKE 'mixing_broadcast:%'",
    )
    const [sound] = rows(db, "key = 'obs_sound'")
    const old: OldSounds = {
      databaseId: getDatabaseId(),
      ports: mixes.flatMap(({ config }) => config?.output?.port || []),
      straight: Boolean(sound?.before),
    }
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [OLD_SOUNDS_KEY, JSON.stringify(old)],
    )
  })
}
