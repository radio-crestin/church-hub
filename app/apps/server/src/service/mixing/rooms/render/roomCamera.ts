import {
  type CameraRequest,
  EAR_HEIGHT_M,
  FOV_DEG,
  MIX_FOV_DEG,
  ORBIT,
  type RoomCamera,
} from './cameraPresets'
import { framedDistance } from './framedDistance'
import { orbitDirection } from './orbitDirection'
import { add } from './vector'
import { MixingInputError } from '../../console/mixingErrors'
import { round, roundVec } from '../geometry/vector'
import type { MicPosition, RoomGeometry } from '../types'

/** The mix-position camera: at a mic position, ear height, facing the front wall, turned and tilted as asked. */
function mixPositionCamera(
  micPositions: MicPosition[],
  request: CameraRequest,
): RoomCamera {
  const mic = request.micPositionId
    ? micPositions.find((m) => m.id === request.micPositionId)
    : (micPositions.find((m) => m.primary) ?? micPositions[0])
  if (!mic) {
    throw new MixingInputError(
      request.micPositionId
        ? `No mic position "${request.micPositionId}" in this room`
        : 'mix-position needs a mic position in the room (room_set_mic_position)',
    )
  }
  const eye = {
    ...mic.position,
    z: mic.position.z > 0.3 ? mic.position.z : EAR_HEIGHT_M,
  }
  // Toward the front wall, turned by azimuth (positive = to the right: +x while facing -y), tilted by elevation.
  const look = orbitDirection(
    180 - (request.azimuthDeg ?? 0),
    request.elevationDeg ?? -5,
  )
  return {
    eye: roundVec(eye),
    target: roundVec(add(eye, look)),
    fovDeg: MIX_FOV_DEG,
    description: `from the mic position "${mic.name}", looking at the front wall`,
  }
}

/**
 * The camera for a request: a preset (azimuth, elevation or distance
 * overriding its own), free angles around the room's centre, or the view
 * from a mic position.
 */
export function roomCamera(
  geometry: RoomGeometry,
  micPositions: MicPosition[],
  request: CameraRequest,
  aspect: number,
): RoomCamera {
  const free =
    request.azimuthDeg !== undefined || request.elevationDeg !== undefined
  const view = request.view ?? (free ? undefined : 'iso')
  if (view === 'mix-position') return mixPositionCamera(micPositions, request)
  const { min, max } = geometry.stats.bounds
  const centre = {
    x: (min.x + max.x) / 2,
    y: (min.y + max.y) / 2,
    z: (min.z + max.z) / 2,
  }
  const preset = view ? ORBIT[view] : undefined
  const azimuthDeg = request.azimuthDeg ?? preset?.azimuthDeg ?? 0
  const elevationDeg = Math.max(
    -89.9,
    Math.min(89.9, request.elevationDeg ?? preset?.elevationDeg ?? 20),
  )
  const direction = orbitDirection(azimuthDeg, elevationDeg)
  const distanceM =
    request.distanceM ?? framedDistance(geometry, centre, direction, aspect)
  const angles = `azimuth ${round(azimuthDeg, 1)}°, elevation ${round(elevationDeg, 1)}°, ${round(distanceM, 1)} m from the centre`
  return {
    eye: roundVec(add(centre, direction, distanceM)),
    target: roundVec(centre),
    fovDeg: FOV_DEG,
    description:
      preset && view ? `${view}: ${preset.words} (${angles})` : angles,
  }
}
