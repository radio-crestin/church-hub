import { type BroadcastRun, broadcastRun } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { readObsSound } from '../../obs/sound/store/readObsSound'
import { feedStates } from '../output/feedStates'
import { obsFeedStatus } from '../output/obsFeedStatus'
import { renderState } from '../render/renderState'
import { readBroadcast } from '../store/readBroadcast'
import type { BroadcastStatus, ObsFeedStatus } from '../types'

type EngineStatus = Record<string, unknown> & { output?: unknown }

/** Another virtual mixer plays: nothing of this one runs. */
const NOT_PLAYING: BroadcastRun = {
  running: false,
  starting: false,
  deviceId: null,
  consoleDeviceId: null,
  problem: null,
}
const STOPPED: EngineStatus = { running: false, sampleRate: 0, latencyMs: 0 }

/** OBS's feeds; the sources Church Hub hid there (AI Mixing's) aren't heard, so they aren't other audio. */
function obsFeeds(): ObsFeedStatus | null {
  const status = obsFeedStatus()
  if (!status) return null
  const hidden = new Set(readObsSound().hidden.map((item) => item.sourceName))
  return {
    ...status,
    otherAudio: status.otherAudio.filter((name) => !hidden.has(name)),
  }
}

/**
 * How a virtual mixer's mix is (the one that plays, when none is named): the running engine's status (health, loudness, channels, buses, inserts, content,
 * profile, output, playback, solo) with what only the server knows (enabled, why it stopped, OBS's feed inputs, a
 * render). Stopped: no call to the audio process, so asking costs nothing.
 */
export async function broadcastStatus(
  mixerId = playingMixerId(),
): Promise<BroadcastStatus> {
  const { config, live } = readBroadcast(mixerId)
  const run = mixerId === playingMixerId() ? broadcastRun() : NOT_PLAYING
  const engine = run.running
    ? await callBroadcast<EngineStatus>('status')
    : STOPPED
  const output =
    engine.output && typeof engine.output === 'object'
      ? { ...engine.output, feeds: feedStates(), obs: obsFeeds() }
      : null
  return {
    sampleRate: 0,
    latencyMs: 0,
    ...engine,
    running: run.running,
    starting: run.starting,
    enabled: live.enabled,
    problem: run.problem,
    deviceId: run.deviceId,
    targetLufs: config.targetLufs,
    output,
    render: renderState(),
  }
}
