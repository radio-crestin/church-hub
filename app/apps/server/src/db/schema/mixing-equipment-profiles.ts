import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Equipment profiles people and agents saved: mics (stage and measurement)
 * and speakers, from their datasheets, with a measurement mic's imported
 * calibration. The built-in models live in code
 * (service/mixing/equipment); a row with a built-in model's id is a saved
 * copy that stands in for it. Local to this computer. Created by the
 * add-mixing-equipment-profiles migration.
 */
export const mixingEquipmentProfiles = sqliteTable(
  'mixing_equipment_profiles',
  {
    // The slug of the model's name: `shure-sm58`.
    id: text('id').primaryKey(),
    // 'mic' | 'speaker'
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    // JSON: every datasheet field (a mic's response curve included).
    data: text('data').notNull(),
    // JSON: the calibration's summary (source, type, serial, range, warnings).
    calibration: text('calibration'),
    // JSON: the calibration table, [Hz, dB] or [Hz, dB, phase°] rows.
    calibrationTable: text('calibration_table'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
)
