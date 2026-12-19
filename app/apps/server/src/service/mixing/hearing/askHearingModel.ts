import { readFileSync } from 'node:fs'
import { generateText } from 'ai'

import { hearingModel } from './hearingModel'
import type { HearingSettings } from './types'

const SYSTEM =
  "You are a live sound engineer's ears in a church. You hear one channel or mix of the service. " +
  'Answer the question about what you hear: tone (muddy, boxy, harsh, thin, sibilant), level and dynamics, ' +
  'noise, hum, feedback or ringing (with the pitch), distortion, and how it sits in the mix. Be specific, with frequencies ' +
  "where you can, and say plainly when you can't tell. Short: at most 8 sentences."

/** What the setting's model says it hears in the clip, asked the question. */
export async function askHearingModel(
  settings: HearingSettings,
  clipPath: string,
  about: string,
  question: string,
  signal?: AbortSignal,
): Promise<string> {
  const { text } = await generateText({
    model: hearingModel(settings),
    system: SYSTEM,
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
