import { join } from 'node:path'

import { roomDir } from './roomDir'
import type { RoomPicture } from './types'

/** The stored copy of a room picture. */
export function pictureFile(roomId: string, picture: RoomPicture): string {
  return join(roomDir(roomId), 'pictures', picture.file)
}
