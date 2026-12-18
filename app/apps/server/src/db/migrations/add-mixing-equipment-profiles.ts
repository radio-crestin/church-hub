import type { Database } from 'bun:sqlite'

/** Adds the equipment profiles (`mixing_equipment_profiles`); see db/schema/mixing-equipment-profiles.ts. Idempotent. */
export function addMixingEquipmentProfiles(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_equipment_profiles (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      data TEXT NOT NULL,
      calibration TEXT,
      calibration_table TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
}
