import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * The rooms the church mixes in (Mixing › Settings › Rooms): their shape, speakers,
 * measurement-mic positions, pictures and measurements. Local to this
 * computer. The first room keeps the id "main" that memory rows and sound
 * notes already use. Created by the add-mixing-rooms migration.
 */
export const mixingRooms = sqliteTable('mixing_rooms', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  materials: text('materials'),
  micProfileId: text('mic_profile_id'),
  // JSON RoomDimensions
  dimensions: text('dimensions'),
  // JSON RoomGeometry (the compiled model)
  geometry: text('geometry'),
  // JSON Speaker[], MicPosition[], RoomPicture[], MeasurementLink[]
  speakers: text('speakers').notNull(),
  micPositions: text('mic_positions').notNull(),
  pictures: text('pictures').notNull(),
  measurements: text('measurements').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
