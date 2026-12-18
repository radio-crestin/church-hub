import { mkdirSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

import { changeRoom } from './changeRoom'
import { roomDir } from './roomDir'
import { slugify } from './slugify'
import type { RoomPicture } from './types'
import { uniqueId } from './uniqueId'
import { MixingInputError } from '../console/mixingErrors'

export const PICTURE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
  '.gif',
  '.bmp',
  '.tif',
  '.tiff',
]

const MAX_BYTES = 40 * 1024 * 1024

/** Stores a copy of a photo of the room in its pictures folder. */
export function attachPicture(
  roomId: string,
  fileName: string,
  data: Uint8Array,
  caption?: string,
): RoomPicture {
  const ext = extname(fileName).toLowerCase()
  if (!PICTURE_EXTENSIONS.includes(ext)) {
    throw new MixingInputError(
      `Not a picture: ${fileName} (${PICTURE_EXTENSIONS.join(', ')})`,
    )
  }
  if (data.length === 0) throw new MixingInputError('The picture is empty')
  if (data.length > MAX_BYTES) {
    throw new MixingInputError('The picture is larger than 40 MB')
  }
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
