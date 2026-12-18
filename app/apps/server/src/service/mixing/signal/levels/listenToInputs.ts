import { levelStats } from './levelStats'
import type { ChannelLevels } from './types'
import { connectedSession } from '../../console/consoleConnection'
import { onMeterFrame, syncConsoleMeters } from '../../meters/consoleMeters'
import { clearMeterWatch, setMeterWatch } from '../../meters/meterWatches'
import type { StripLevel } from '../../meters/types'

const INPUT = /^ch\/(\d+)$/

const loudest = (level: StripLevel) =>
  Array.isArray(level) ? Math.max(...level) : level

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
  const readings = new Map<number, number[]>()
  const stop = onMeterFrame((event) => {
    if (event.set !== 'levels') return
    const frame = new Map<number, number>()
    for (const [strip, level] of Object.entries(event.frame.levels)) {
      const channel = INPUT.exec(strip)?.[1]
      if (!channel) continue
      const db = loudest(level)
      frame.set(Number(channel), db)
      const list = readings.get(Number(channel)) ?? []
      list.push(db)
      readings.set(Number(channel), list)
    }
    if (frame.size) options.onLevel?.(frame)
  })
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
    .map(([channel, dbs]) => ({ channel, ...levelStats(dbs) }))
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
