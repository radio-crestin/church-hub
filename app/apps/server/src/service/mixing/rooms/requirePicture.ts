import type { Room, RoomPicture } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The room's picture with this id; an error naming its pictures otherwise. */
export function requirePicture(room: Room, pictureId: string): RoomPicture {
  const picture = room.pictures.find((p) => p.id === pictureId)
  if (picture) return picture
  throw new MixingInputError(
    `No picture "${pictureId}". The pictures: ${room.pictures.map((p) => p.id).join(', ') || 'none'}`,
  )
}
