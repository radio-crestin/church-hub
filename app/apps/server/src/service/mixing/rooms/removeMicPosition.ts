import { changeRoom } from './changeRoom'
import type { MicPosition } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** Removes a mic position (speakers meant for it lose the link); returns those left. */
export function removeMicPosition(
  roomId: string,
  micPositionId: string,
): MicPosition[] {
  return changeRoom(roomId, (room) => {
    if (!room.micPositions.some((m) => m.id === micPositionId)) {
      throw new MixingInputError(
        `No mic position "${micPositionId}". The positions: ${room.micPositions.map((m) => m.id).join(', ') || 'none'}`,
      )
    }
    room.micPositions = room.micPositions.filter((m) => m.id !== micPositionId)
    for (const s of room.speakers) {
      if (s.servesPositionId === micPositionId) delete s.servesPositionId
    }
  }).micPositions
}
