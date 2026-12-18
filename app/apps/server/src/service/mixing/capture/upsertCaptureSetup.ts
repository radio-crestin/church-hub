import type { CaptureSetup } from './types'
import { getDatabase } from '../../../db'
import { mixingCaptureSetups } from '../../../db/schema/mixing-capture-setups'

const json = (value: unknown) =>
  value === undefined ? null : JSON.stringify(value)

/** Stores the setup as given. */
export function upsertCaptureSetup(setup: CaptureSetup): CaptureSetup {
  const row = {
    name: setup.name,
    previousNames: JSON.stringify(setup.previousNames),
    mic: JSON.stringify(setup.mic),
    calibration: json(setup.calibration),
    route: setup.route,
    mixer: json(setup.mixer),
    computer: JSON.stringify(setup.computer),
    interfaceNotes: setup.interfaceNotes ?? null,
    lastLevelCheck: json(setup.lastLevelCheck),
    createdAt: new Date(setup.createdAt),
    updatedAt: new Date(setup.updatedAt),
  }
  getDatabase()
    .insert(mixingCaptureSetups)
    .values({ ...row, id: setup.id })
    .onConflictDoUpdate({ target: mixingCaptureSetups.id, set: row })
    .run()
  return setup
}
