import { readFileSync } from 'node:fs'
import { generateText } from 'ai'

import { hearingModel } from './hearingModel'
import { HEARING_ROLE } from './hearingRole'
import type { KeyedHearingSettings } from './types'

/** What the setting's model says it hears in the clip, asked the question. */
export async function askHearingModel(
  settings: KeyedHearingSettings,
  clipPath: string,
  about: string,
  question: string,
  signal?: AbortSignal,
): Promise<string> {
  const { text } = await generateText({
    model: hearingModel(settings),
    system: HEARING_ROLE,
    abortSignal: signal,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: `${about}\n\n${question}` },
          {
            type: 'file',
            data: readFileSync(clipPath),
            mediaType: 'audio/wav',
          },
        ],
      },
    ],
  })
  return text.trim()
}
