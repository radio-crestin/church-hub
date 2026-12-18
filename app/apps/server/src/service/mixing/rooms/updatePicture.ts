import { changeRoom } from './changeRoom'
import { requirePicture } from './requirePicture'
import type { RoomPicture } from './types'

/** Changes a picture's caption; an empty one removes it. */
export function updatePicture(
  roomId: string,
  pictureId: string,
  caption: string,
): RoomPicture {
  let saved!: RoomPicture
  changeRoom(roomId, (room) => {
    saved = requirePicture(room, pictureId)
    if (caption.trim()) saved.caption = caption.trim()
    else delete saved.caption
  })
  return saved
}
