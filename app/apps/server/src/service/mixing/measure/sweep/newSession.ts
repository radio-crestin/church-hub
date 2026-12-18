import type { CaptureSetup } from '../../capture/types'
import type { MeasurementSession } from '../store/types'

/** A new measurement's session.json: the setup and mic it is captured with, no captures yet. */
export function newSession(
  id: string,
  roomId: string,
  setup: CaptureSetup,
  kind: MeasurementSession['kind'],
): MeasurementSession {
  const calibration = setup.calibration
  return {
    id,
    roomId,
    setupId: setup.id,
    micId: setup.mic.profileId ?? setup.mic.name,
    ...(calibration && {
      calibration: {
        type: calibration.type,
        ...(calibration.serial && { serial: calibration.serial }),
        ...(calibration.orientationDeg !== undefined && {
          orientationDeg: calibration.orientationDeg,
        }),
        ...(calibration.source && { source: calibration.source }),
      },
    }),
    kind,
    createdAt: new Date().toISOString(),
    captures: [],
  }
}
