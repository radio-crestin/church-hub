import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * A room's stage (Mixing › Settings › Stage): its mics and sources, each on the
 * console inputs it feeds, who sings and plays on them, and who stands in for
 * a song or an event. One row per room, its lists as JSON: the stage rules
 * (service/mixing/stage) work on the whole stage at once. Created by the
 * add-mixing-stage migration.
 */
export const mixingStages = sqliteTable('mixing_stages', {
  roomId: text('room_id').primaryKey(),
  mics: text('mics').notNull(),
  sources: text('sources').notNull(),
  performers: text('performers').notNull(),
  singerChanges: text('singer_changes').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
