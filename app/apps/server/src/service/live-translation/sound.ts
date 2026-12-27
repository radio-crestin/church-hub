import { log } from '../../utils/fileLogger'
import { audioRequest, onAudioEvent } from '../mixing/audio/audioSidecarClient'

/**
 * The translation's sound, through the app's audio process (`speech.*`,
 * docs/audio-process.md): what the microphone hears, and what the engines say
 * played on this computer.
 */

const warn = (msg: string, error: unknown) =>
  log('live-translation-sound', 'warn', msg, { error: String(error) })

interface SoundOptions {
  /** The cards to open; the computer's default ones when not named. */
  inputDeviceId?: string
  outputDeviceId?: string
  /** Also opens the card `playTranslation` plays on. */
  plays: boolean
  /** 40 ms of the microphone: 16-bit samples, mono, 16 kHz. */
  onHeard: (pcm: Buffer) => void
  /** The sound stopped by itself: a card went, or the audio process did. */
  onLost: (reason: string) => void
}

/** Stops following the running sound; null while there is none. */
let unfollow: (() => void) | null = null

export async function startSound(options: SoundOptions): Promise<void> {
  const { inputDeviceId, outputDeviceId, plays, onHeard, onLost } = options
  await audioRequest('speech.start', { inputDeviceId, outputDeviceId, plays })

  unfollow = onAudioEvent((event) => {
    if (event.event === 'speech.heard') {
      onHeard(Buffer.from(String(event.data), 'base64'))
    } else if (
      event.event === 'speech.ended' ||
      event.event === 'process.exited'
    ) {
      unfollow?.()
      unfollow = null
      onLost(String(event.reason ?? event.event))
    }
  })
}

/** Plays more of the translation: 16-bit samples, mono, 24 kHz. */
export function playTranslation(pcm: Buffer): void {
  if (!unfollow) return
  audioRequest('speech.say', { data: pcm.toString('base64') }).catch((error) =>
    warn('A piece of the translation was not played', error),
  )
}

export async function stopSound(): Promise<void> {
  if (!unfollow) return
  unfollow()
  unfollow = null
  await audioRequest('speech.stop').catch((error) =>
    warn('The sound did not stop', error),
  )
}
