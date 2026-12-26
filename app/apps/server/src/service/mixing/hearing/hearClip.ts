import { askHearingModel } from './askHearingModel'
import { cutClip } from './cutClip'
import { CODEX_HEARING_MODEL } from './hearingDefaults'
import { HEARING_PROVIDER_NAMES } from './hearingProviderName'
import { readHearingSettings } from './readHearingSettings'
import { MixingPermissionError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import type { ToolCaller } from '../mcp/types'
import { conversationOf } from '../terminals/chat/conversationOf'

export interface HearInput {
  captureId: string
  track: number
  question: string
  fromS: number
  seconds: number
}

export type Heard =
  | { heard: 'yourself'; label: string; seconds: number; then: string }
  | {
      heard: string
      label: string
      seconds: number
      answer: string
      next: string
    }

/**
 * audio_hear: a capture track's clip heard by an audio model, only while an administrator allows audio to leave
 * this computer (Settings › Mixing › Listening and analysis). A Codex conversation on GPT-6.3 Astra hears it itself, in its own
 * turn; any other caller gets the provider's answer. The caller's chat says what left and where to, before it goes.
 */
export async function hearClip(
  input: HearInput,
  caller: ToolCaller,
): Promise<Heard> {
  const settings = readHearingSettings()
  if (!settings.allowed) {
    throw new MixingPermissionError(
      'Hearing is off on this computer: the clip would leave it, so an administrator turns it on in Settings › Mixing › Listening and analysis. Measure instead (audio_analyze, audio_spectrogram).',
    )
  }
  const clip = await cutClip(
    input.captureId,
    input.track,
    input.fromS,
    input.seconds,
  )
  const about = `${clip.label}, ${clip.seconds.toFixed(1)} s (capture ${input.captureId}, track ${input.track}).`
  const chat = conversationOf(caller.sessionId)
  const sent = (to: string) => {
    mixingLogger.info('A clip left this computer to be heard', {
      to,
      label: clip.label,
      seconds: clip.seconds,
    })
    chat?.post({
      id: `notice-audio-${Date.now()}`,
      kind: 'notice',
      text: '',
      key: 'audioSent',
      values: { seconds: clip.seconds.toFixed(0), label: clip.label, to },
    })
  }
  if (
    settings.codex &&
    chat?.hear(
      clip.path,
      `The clip you asked to hear (audio_hear): ${about}\n${input.question}`,
    )
  ) {
    sent(`Codex (${CODEX_HEARING_MODEL})`)
    return {
      heard: 'yourself',
      label: clip.label,
      seconds: clip.seconds,
      then: 'The clip comes into this conversation as audio right after this result: listen to it and answer the question yourself.',
    }
  }
  const to = `${HEARING_PROVIDER_NAMES[settings.provider]} (${settings.model})`
  sent(to)
  const answer = await askHearingModel(
    settings,
    clip.path,
    about,
    input.question,
    caller.signal,
  )
  return {
    heard: to,
    label: clip.label,
    seconds: clip.seconds,
    answer,
    next: 'Check what it heard against the measures (audio_analyze) before you act on it; then change it or propose it (proposal_save, with the answer as evidence).',
  }
}
