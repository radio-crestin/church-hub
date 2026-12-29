import { agentAsksFirst } from './agentAsksFirst'
import { beginListen } from './beginListen'
import { captureLoop } from './captureLoop'
import { capturesNow } from './capturesNow'
import { currentListen } from './currentListen'
import { endListen } from './endListen'
import { listenFindings, NOISE_FLOOR_DBFS } from './listenFindings'
import { listenStatusOf } from './listenStatusOf'
import { listenTake } from './listenTake'
import { loopAudioDevice } from './loopAudioDevice'
import { planLoopListen } from './planLoopListen'
import { refuseWhileHeld } from './refuseWhileHeld'
import { type LoopRecording, startLoopRecording } from './startLoopRecording'
import { stripLevelOver } from './stripLevelOver'
import type { Listener, ListenMode, LoopHeard } from './types'
import { inConsoleTurn } from '../changes/consoleTurn'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'
import { writerOf } from '../mcp/writerOf'
import type { Recording } from '../recordings/types'
import { activeSoloLoop } from '../soloLoop/activeSoloLoop'
import { soloLoopLabel } from '../soloLoop/soloLoopLabel'

/** The solo takes a moment to settle on the console before the loop is worth hearing. */
const SETTLE_MS = 400

export interface ListenRequest {
  strip: string
  seconds: number
  mode: ListenMode | null
  audioDevice?: string
  /** Keep what it heard as a recording (the default): a later listen can be compared with it. */
  record: boolean
  /** The person said yes to it, the headphones being in use or a service live (agentAsksFirst). */
  personAgreed: boolean
  /** The recording's name; Church Hub's own ("Listen: Ch 5") when left out. */
  name?: string
}

/**
 * Hears a strip the way whoever wears the phones hears it: solos it alone,
 * measures the solo loop's USB channels for `seconds` beside the console's own
 * meter for it, keeps them as a recording when asked (the default), and puts
 * every solo back, also when the capture fails. AI Mixing: listen.
 */
export async function listenThroughLoop(
  request: ListenRequest,
  caller: ToolCaller,
) {
  const by: Listener = {
    userId: caller.userId,
    agent: caller.agent,
    forCapture: true,
  }
  const session = connectedSession()
  const loop = activeSoloLoop()
  const plan = await planLoopListen(session, loop)
  const card = await loopAudioDevice(request.audioDevice)
  // A take is a recording: refused before any solo moves while another recording or the playback holds the console.
  if (request.record) refuseWhileHeld()
  const mine = await inConsoleTurn(async () => {
    const held = currentListen()
    if (held && held.by.agent === null) {
      throw new MixingInputError(
        `Someone is listening to ${held.label} on the phones now: ask them before listening to something else.`,
      )
    }
    await agentAsksFirst(by, request.personAgreed)
    return beginListen(request.strip, request.mode, by, caller.permissions)
  })
  capturesNow.add(mine.id)
  const status = listenStatusOf(mine)
  let heard: LoopHeard
  let meter: Awaited<ReturnType<typeof stripLevelOver>>
  let restoreFailed: string[] = []
  // A person who took the phones during the capture keeps them: only this capture's own listen ends.
  let takenOver: string | null = null
  let take: LoopRecording | null = null
  let kept: Recording | null = null
  try {
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
    if (request.record) {
      take = await startLoopRecording({
        card,
        name: request.name?.trim() || `Listen: ${status.label}`,
        take: listenTake(mine, request, loop, plan.usbSends),
        writer: writerOf(caller, `Listen: ${status.label}`),
      })
    }
    ;[heard, meter] = await Promise.all([
      captureLoop(card, plan.usbSends, request.seconds),
      stripLevelOver(status.strip, request.seconds),
    ])
  } finally {
    try {
      kept = take ? await take.stop() : null
    } finally {
      await endOwnListen()
    }
  }
  async function endOwnListen() {
    capturesNow.delete(mine.id)
    await inConsoleTurn(async () => {
      const now = currentListen()
      if (now?.id === mine.id) {
        restoreFailed = (await endListen(mine)).restoreFailed
      } else {
        takenOver = now?.label ?? null
      }
    })
  }
  const loudest = heard.channels.reduce((a, b) =>
    b.peakDbfs > a.peakDbfs ? b : a,
  )
  const offset = loop?.offsetDb
  return {
    target: { strip: status.strip, label: status.label },
    ...(kept && {
      recordingId: kept.id,
      openWith: 'recording_analyze / recording_spectrogram',
    }),
    loop: {
      channels: loop?.channels ?? [],
      label: soloLoopLabel(loop),
      usbSends: plan.usbSends,
      audioDevice: card.device.name,
    },
    seconds: heard.seconds,
    levels: {
      peakDbfs: loudest.peakDbfs,
      rmsDbfs: loudest.rmsDbfs,
      crestDb: loudest.crestDb,
      noiseFloorDbfs: loudest.noiseFloorDbfs,
      ...(offset !== undefined && {
        peakOnMixer: `about ${Math.round((loudest.peakDbfs - offset) * 10) / 10} dBFS on the mixer`,
      }),
    },
    ...(meter && { mixerMeter: meter }),
    spectrum: loudest.bands,
    ...(heard.stereo && { stereo: heard.stereo }),
    findings: listenFindings(loudest),
    solo: {
      mode: request.mode,
      ...(status.clearedSolos.length > 0 && {
        clearedAndPutBack: status.clearedSolos,
      }),
      ...(restoreFailed.length > 0 && { restoreFailed }),
    },
    notes: [
      ...plan.notes,
      ...(heard.droppedFrames > 0
        ? [
            `${heard.droppedFrames} frames were lost on the way: the computer fell behind.`,
          ]
        : []),
      ...(offset === undefined
        ? [
            'The phones knob sits between the solo bus and the loop, so the absolute level is unknown: listen to a strip with steady signal, compare with its meter (mixerMeter), and save the difference as device_update soloLoop offsetDb.',
          ]
        : []),
      ...(request.mode === 'afl' && loudest.peakDbfs <= NOISE_FLOOR_DBFS
        ? [
            'The listen was after the fader: a muted or pulled-down strip is heard as silence. Listen again with mode "pfl" to hear its input.',
          ]
        : []),
      ...(restoreFailed.length > 0
        ? [
            "Some solos didn't go back, so the listen stays on: stopping it in Mixing tries again.",
          ]
        : []),
      ...(takenOver
        ? [
            `Someone started listening to ${takenOver} during the capture: their listen stays on, and the console's solos go back when it ends.`,
          ]
        : []),
    ],
  }
}
