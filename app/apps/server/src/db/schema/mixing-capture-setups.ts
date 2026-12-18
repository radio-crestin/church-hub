import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * How the computer hears a measurement mic (AI Mixing's capture setups):
 * the mic and its calibration, the route (a console input or an audio
 * interface), and the computer's audio device and channel. Local to this
 * computer. Created by the add-mixing-capture-setups migration.
 */
export const mixingCaptureSetups = sqliteTable('mixing_capture_setups', {
  // Stable, from the mic and the route ("ecm8000-mixer"); a rename keeps it.
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // JSON string[]: names it had, which still find it
  previousNames: text('previous_names').notNull(),
  // JSON CaptureMic, MicCalibration
  mic: text('mic').notNull(),
  calibration: text('calibration'),
  // 'mixer' | 'usb-interface'
  route: text('route').notNull(),
  // JSON CaptureMixerInput, ComputerAudio, LevelCheck
  mixer: text('mixer'),
  computer: text('computer').notNull(),
  interfaceNotes: text('interface_notes'),
  lastLevelCheck: text('last_level_check'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
