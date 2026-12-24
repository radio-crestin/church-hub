import { createHash } from 'node:crypto'
import type { z } from 'zod'

import {
  type AiMixingBroadcast,
  aiMixingBroadcastSchema,
  aiMixingEngineSchema,
} from './aiMixingSchema'
import { MixingInputError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import type { AiMixingCard, AiMixingFile } from '../types'

function parsed({ name, text: content }: AiMixingFile): unknown {
  try {
    return JSON.parse(content)
  } catch {
    throw new MixingInputError(
      `"${name}" can't be read: it isn't one of AI Mixing's files, or it is cut short.`,
      text('aiMixing.unreadable', { file: name }),
    )
  }
}

/** A file whose contents don't have the shape AI Mixing writes: which value is wrong goes in the message. */
function checked<S extends z.ZodType>(
  schema: S,
  value: unknown,
  file: string,
): z.infer<S> {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  const [issue] = result.error.issues
  throw new MixingInputError(
    `"${file}" has a value AI Mixing doesn't write (${issue?.path.join('.')}: ${issue?.message}).`,
    text('aiMixing.unreadable', { file }),
  )
}

const has = (value: unknown, key: string) =>
  typeof value === 'object' && value !== null && key in value

/**
 * AI Mixing's files, told apart by what is in them and not by their names (a download may rename them): the mix
 * (broadcast.json), needed, and the engine's settings (audio-engine.json), its card.
 */
export function readAiMixingFiles(files: AiMixingFile[]): {
  mix: AiMixingBroadcast
  card: AiMixingCard | null
  fingerprint: string
} {
  let mix: AiMixingBroadcast | null = null
  let card: AiMixingCard | null = null
  for (const file of files) {
    const value = parsed(file)
    if (has(value, 'config')) {
      mix = checked(aiMixingBroadcastSchema, value, file.name).config
    } else if (has(value, 'slots')) {
      const engine = checked(aiMixingEngineSchema, value, file.name)
      card = {
        deviceId: engine.deviceId,
        deviceName: engine.deviceName,
        sampleRate: engine.sampleRate,
        bufferFrames: engine.bufferSize,
        hostFxSlots: engine.slots.length,
      }
    } else {
      throw new MixingInputError(
        `"${file.name}" isn't broadcast.json or audio-engine.json from AI Mixing.`,
        text('aiMixing.notAiMixing', { file: file.name }),
      )
    }
  }
  if (!mix) {
    throw new MixingInputError(
      'broadcast.json, which holds the mix, is missing.',
      text('aiMixing.noMix'),
    )
  }
  const hash = createHash('sha256')
  for (const file of files) hash.update(file.text).update('\0')
  return { mix, card, fingerprint: hash.digest('hex') }
}
