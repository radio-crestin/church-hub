import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { changeRoom } from './changeRoom'
import { checkPictureSize } from './checkPictureSize'
import { pictureExtension } from './pictureExtension'
import { roomDir } from './roomDir'
import { slugify } from './slugify'
import type { RoomPicture } from './types'
import { uniqueId } from './uniqueId'

/** Stores a copy of a photo of the room in its pictures folder. */
export function attachPicture(
  roomId: string,
  fileName: string,
  data: Uint8Array,
  caption?: string,
): RoomPicture {
  const ext = pictureExtension(fileName)
  checkPictureSize(data.length)
  let saved!: RoomPicture
  changeRoom(roomId, (room) => {
    const base = slugify(fileName.slice(0, -ext.length))
    const id = uniqueId(base, (c) => room.pictures.some((p) => p.id === c))
    const folder = join(roomDir(roomId), 'pictures')
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, `${id}${ext}`), data)
    saved = {
      id,
      file: `${id}${ext}`,
      ...(caption?.trim() && { caption: caption.trim() }),
      addedAt: new Date().toISOString(),
    }
    room.pictures.push(saved)
  })
  return saved
}
