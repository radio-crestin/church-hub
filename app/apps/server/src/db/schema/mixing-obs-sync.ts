import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * OBS camera sync profiles: the mixer audio's sync offset and each camera's
 * Render Delay, saved per setup (an OBS scene, a venue, a camera rig) to put
 * back without measuring again. Not synced. Created by the
 * add-mixing-obs-sync migration.
 */
export const mixingObsSyncProfiles = sqliteTable('mixing_obs_sync_profiles', {
  // The name, lowercased: names are unique whatever their case.
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // The OBS scene it is for; NULL for any.
  sceneName: text('scene_name'),
  // JSON: { audio: { name, offsetMs }, cameras: [{ name, renderDelayMs }] }
  settings: text('settings').notNull(),
  // The sync test it came from; NULL when saved from what OBS had.
  runId: text('run_id'),
  savedAt: integer('saved_at', { mode: 'timestamp_ms' }).notNull(),
})
