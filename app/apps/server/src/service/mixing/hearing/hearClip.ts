import { askHearingModel } from './askHearingModel'
import { askCodex } from './codex/askCodex'
import { cutClip } from './cutClip'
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

export interface Heard {
  /** Who heard it: the service and its model. */
  heard: string
  label: string
  seconds: number
  answer: string
  next: string
}

/**
 * audio_hear: a capture track's clip heard by an audio model, unless hearing was turned off here (Settings › Mixing ›
 * Listening and analysis). Codex hears it with the account signed in there; no key is used unless an administrator chose a service
 * with one. Nothing leaves this computer but the clip asked about, and the caller's chat says what left and where to.
 */
export async function hearClip(
  input: HearInput,
  caller: ToolCaller,
): Promise<Heard> {
  const settings = readHearingSettings()
  if (!settings.allowed) {
    throw new MixingPermissionError(
      'Hearing was turned off on this computer: an administrator turns it on in Settings › Mixing › Listening and analysis. Measure instead (audio_analyze, audio_spectrogram).',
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
  let to = ''
  const sending = (model: string) => {
    to = `${HEARING_PROVIDER_NAMES[settings.provider]} (${model})`
    mixingLogger.info('A clip leaves this computer to be heard', {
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
  let answer: string
  if (settings.provider === 'codex') {
    answer = await askCodex(
      settings,
      clip.path,
      about,
      input.question,
      sending,
      caller.signal,
    )
  } else {
    sending(settings.model)
    answer = await askHearingModel(
      { ...settings, provider: settings.provider },
      clip.path,
      about,
      input.question,
      caller.signal,
    )
  }
  return {
    heard: to,
    label: clip.label,
    seconds: clip.seconds,
    answer,
    next: 'Check what it heard against the measures (audio_analyze) before you act on it; then change it or propose it (proposal_save, with the answer as evidence).',
  }
}
