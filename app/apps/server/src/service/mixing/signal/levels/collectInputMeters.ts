import type { Reading } from './levelStats'
import { onMeterFrame } from '../../meters/consoleMeters'
import type { StripLevel } from '../../meters/types'

const INPUT = /^ch\/(\d+)$/

const loudest = (level: StripLevel) =>
  Array.isArray(level) ? Math.max(...level) : level

/**
 * Keeps every input channel's meter reading (pre-fader) with the time it came, until the returned stop. It only
 * hears frames: the caller asks the console to stream them (a meter watch) for as long as it needs them.
 * `onLevel` hears each frame's input levels as they arrive.
 */
export function collectInputMeters(
  onLevel?: (levels: Map<number, number>) => void,
): { readings: Map<number, Reading[]>; stop: () => void } {
  const readings = new Map<number, Reading[]>()
  const stop = onMeterFrame((event) => {
    if (event.set !== 'levels') return
    const atMs = Date.now()
    const frame = new Map<number, number>()
    for (const [strip, level] of Object.entries(event.frame.levels)) {
      const channel = INPUT.exec(strip)?.[1]
      if (!channel) continue
      const db = loudest(level)
      frame.set(Number(channel), db)
      const list = readings.get(Number(channel)) ?? []
      list.push({ atMs, db })
      readings.set(Number(channel), list)
    }
    if (frame.size) onLevel?.(frame)
  })
  return { readings, stop }
}
