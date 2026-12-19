import { broadcastRun } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { feedStates } from '../output/feedStates'
import { obsFeedStatus } from '../output/obsFeedStatus'
import { renderState } from '../render/renderState'
import { readBroadcast } from '../store/readBroadcast'
import type { BroadcastStatus } from '../types'

type EngineStatus = Record<string, unknown> & { output?: unknown }

const STOPPED: EngineStatus = { running: false, sampleRate: 0, latencyMs: 0 }

/**
 * How the broadcast mix is: the running engine's status (health, loudness, channels, buses, inserts, content,
 * profile, output, playback, solo) with what only the server knows (enabled, why it stopped, OBS's feed inputs, a
 * render). Stopped: no call to the audio process, so asking costs nothing.
 */
export async function broadcastStatus(): Promise<BroadcastStatus> {
  const { config, live } = readBroadcast()
  const run = broadcastRun()
  const engine = run.running
    ? await callBroadcast<EngineStatus>('status')
    : STOPPED
  const output =
    engine.output && typeof engine.output === 'object'
      ? { ...engine.output, feeds: feedStates(), obs: obsFeedStatus() }
      : null
  return {
    sampleRate: 0,
    latencyMs: 0,
    ...engine,
    running: run.running,
    enabled: live.enabled,
    problem: run.problem,
    deviceId: run.deviceId,
    targetLufs: config.targetLufs,
    output,
    render: renderState(),
  }
}
