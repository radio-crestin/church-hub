import type { CaptureSetup } from './types'
import type { mixingCaptureSetups } from '../../../db/schema/mixing-capture-setups'

type CaptureSetupRow = typeof mixingCaptureSetups.$inferSelect

const parsed = <T>(json: string | null): T | undefined =>
  json === null ? undefined : (JSON.parse(json) as T)

/** A stored row as a CaptureSetup. */
export function toCaptureSetup(row: CaptureSetupRow): CaptureSetup {
  const calibration = parsed<CaptureSetup['calibration']>(row.calibration)
  const mixer = parsed<CaptureSetup['mixer']>(row.mixer)
  const lastLevelCheck = parsed<CaptureSetup['lastLevelCheck']>(
    row.lastLevelCheck,
  )
  return {
    id: row.id,
    name: row.name,
    previousNames: JSON.parse(row.previousNames) as string[],
    mic: JSON.parse(row.mic) as CaptureSetup['mic'],
    ...(calibration && { calibration }),
    route: row.route as CaptureSetup['route'],
    ...(mixer && { mixer }),
    computer: JSON.parse(row.computer) as CaptureSetup['computer'],
    ...(row.interfaceNotes !== null && { interfaceNotes: row.interfaceNotes }),
    ...(lastLevelCheck && { lastLevelCheck }),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
