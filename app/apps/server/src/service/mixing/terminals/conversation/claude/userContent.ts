import { readFileSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'

import { IMAGE_MAX_BYTES } from '../../constants'

/** The pictures Claude sees as pictures (the Messages API's image types). */
const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

function imageBlock(path: string) {
  const mediaType = IMAGE_TYPES[extname(path).toLowerCase()]
  if (!mediaType || statSync(path).size > IMAGE_MAX_BYTES) return null
  return {
    type: 'image',
    source: {
      type: 'base64',
      media_type: mediaType,
      data: readFileSync(path).toString('base64'),
    },
  }
}

/**
 * What the person wrote, as a Claude message: their words, then the files
 * they gave by path (saved in the session's folder), and each picture
 * among them as a picture, so Claude sees it as well as finds it.
 */
export function userContent(text: string, files: string[]): unknown[] {
  const list = files.map((path) => `- ${path}`).join('\n')
  const words = files.length
    ? `${text.trim()}\n\nFiles I gave you (${files.map((path) => basename(path)).join(', ')}):\n${list}`.trim()
    : text
  return [
    { type: 'text', text: words },
    ...files.flatMap((path) => imageBlock(path) ?? []),
  ]
}
