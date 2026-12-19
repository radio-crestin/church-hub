import { collectInputMeters } from './collectInputMeters'
import { levelStats } from './levelStats'
import type { ChannelLevels } from './types'
import { connectedSession } from '../../console/consoleConnection'
import { syncConsoleMeters } from '../../meters/consoleMeters'
import { clearMeterWatch, setMeterWatch } from '../../meters/meterWatches'

/**
 * Listens to every input channel's meter (pre-fader) for `ms` and keeps each
 * one's gated levels. The console streams its meters only while this runs
 * (`watchId` names the watch), so nothing flows once the window ends.
 * `onLevel` hears each frame's input levels as they arrive (the phone page
 * shows its mic's level live).
 */
export async function listenToInputs(
  watchId: string,
  ms: number,
  options: {
    signal?: AbortSignal
    onLevel?: (levels: Map<number, number>) => void
  } = {},
): Promise<ChannelLevels[]> {
  connectedSession()
  const { readings, stop } = collectInputMeters(options.onLevel)
  setMeterWatch(watchId, ['levels'])
  try {
    await syncConsoleMeters()
    await waitFor(ms, options.signal)
  } finally {
    stop()
    clearMeterWatch(watchId)
    await syncConsoleMeters()
  }
  return [...readings.entries()]
    .map(([channel, series]) => ({
      channel,
      ...levelStats(series.map((r) => r.db)),
    }))
    .sort((a, b) => a.channel - b.channel)
}

function waitFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms)
    signal?.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      resolve()
    }
  })
}
