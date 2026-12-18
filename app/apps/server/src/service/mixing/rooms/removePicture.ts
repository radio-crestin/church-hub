import { rmSync } from 'node:fs'

import { changeRoom } from './changeRoom'
import { pictureFile } from './pictureFile'
import { requirePicture } from './requirePicture'
import type { RoomPicture } from './types'

/** Deletes a picture and its stored copy; returns the pictures left. */
export function removePicture(
  roomId: string,
  pictureId: string,
): RoomPicture[] {
  return changeRoom(roomId, (room) => {
    const picture = requirePicture(room, pictureId)
    room.pictures = room.pictures.filter((p) => p.id !== pictureId)
    rmSync(pictureFile(roomId, picture), { force: true })
  }).pictures
}
