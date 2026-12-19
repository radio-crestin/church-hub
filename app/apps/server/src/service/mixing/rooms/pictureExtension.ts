import { extname } from 'node:path'

import { MixingInputError } from '../console/mixingErrors'

const PICTURE_EXTENSIONS = [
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

/** A picture file's extension (lower case), or refused when the name isn't a picture's. */
export function pictureExtension(fileName: string): string {
  const ext = extname(fileName).toLowerCase()
  if (!PICTURE_EXTENSIONS.includes(ext)) {
    throw new MixingInputError(
      `Not a picture: ${fileName} (${PICTURE_EXTENSIONS.join(', ')})`,
    )
  }
  return ext
}
