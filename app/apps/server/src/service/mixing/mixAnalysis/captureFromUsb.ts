import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { captureDir } from './capturePaths'
import { playAsRouted } from './practice/playAsRouted'
import type { Capture, UsbSend } from './types'
import { audioRequest } from '../audio/audioSidecarClient'
import { MixingConflictError } from '../console/mixingErrors'
import { PRACTICE_AUDIO_DEVICE } from '../listen/practiceAudioDevice'
import type { PickedAudioDevice } from '../recordings/recorder/pickAudioDevice'

/** One USB capture at a time: a second waits for nothing, it is refused. */
let running: string | null = null

/**
 * Records the USB sends as routed now into the capture's folder for `seconds`, through the audio process (one 24-bit
 * WAV per send: the console's own resolution). It joins the sound card's stream when a recording already has it
 * open, at the same rate, so it never stops or slows one; it changes no routing. Stopped early by `signal`, it keeps
 * what came in.
 */
export async function captureFromUsb(
  id: string,
  card: PickedAudioDevice,
  sends: UsbSend[],
  seconds: number,
  signal?: AbortSignal,
): Promise<
  Omit<Capture, 'id' | 'consoleKey' | 'missing' | 'createdAt' | 'warnings'>
> {
  if (running) {
    throw new MixingConflictError(
      `A capture is running (${running}): wait for it, then capture again.`,
    )
  }
  running = id
  try {
    const take = () => record(id, card, sends, seconds, signal)
    return card.device.id === PRACTICE_AUDIO_DEVICE.id
      ? await playAsRouted(take)
      : await take()
  } finally {
    running = null
  }
}

async function record(
  id: string,
  card: PickedAudioDevice,
  sends: UsbSend[],
  seconds: number,
  signal: AbortSignal | undefined,
) {
  const dir = captureDir(id)
  mkdirSync(dir, { recursive: true })
  const tracks = sends.map((send, i) => ({
    ...send,
    track: i + 1,
    path: join(dir, `${String(send.usb).padStart(2, '0')}.wav`),
  }))
  const started = await audioRequest<{ sampleRate: number }>('record.start', {
    id,
    deviceId: card.device.id,
    tracks: tracks.map((t) => ({ input: t.usb - 1, path: t.path })),
    sampleRate: card.sampleRate ?? card.device.defaultSampleRate ?? 48000,
    levelsMs: 0,
  })
  try {
    await sleep(seconds * 1000, undefined, { signal })
  } catch {
    // stopped early: what came in is kept
  }
  const stopped = await audioRequest<{ frames: number }>('record.stop', {
    id,
  })
  return {
    source: 'usb' as const,
    sampleRate: started.sampleRate,
    startS: 0,
    durationS: stopped.frames / started.sampleRate,
    tracks,
  }
}
