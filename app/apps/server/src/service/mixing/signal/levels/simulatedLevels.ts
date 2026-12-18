import type { ChannelLevels } from './types'

/** A dry run's phone: the level the mic's channel "hears", and what else happens. */
export interface SimulatedPhone {
  levelDbfs: number
  /** With until "ok": the level from the second window on (the user moved closer). */
  thenDbfs?: number
  /** The simulated phone stops playing during window N. */
  stopAfterWindows?: number
  /** Another channel hearing it louder. */
  louderOn?: { channel: number; levelDbfs: number }
  /** The channel with nothing on it (default 40 dB under its level), as if read before Play. */
  noiseFloorDbfs?: number
}

/** One listening window of a dry run: no console needed. */
export async function simulatedLevels(
  channel: number,
  simulate: SimulatedPhone,
  seconds: number,
  round: number,
  onLevel?: (db: number) => void,
  abort?: AbortSignal,
): Promise<ChannelLevels[]> {
  const db =
    round > 0 && simulate.thenDbfs !== undefined
      ? simulate.thenDbfs
      : simulate.levelDbfs
  onLevel?.(db)
  await new Promise<void>((resolve) => {
    const timer = setTimeout(done, Math.min(seconds, 1) * 200)
    abort?.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      resolve()
    }
  })
  const floor = simulate.noiseFloorDbfs ?? db - 40
  const fromPreRoll = simulate.noiseFloorDbfs !== undefined
  const levels = [simulated(channel, db, floor, fromPreRoll)]
  if (simulate.louderOn)
    levels.push(
      simulated(
        simulate.louderOn.channel,
        simulate.louderOn.levelDbfs,
        floor,
        fromPreRoll,
      ),
    )
  return levels
}

function simulated(
  channel: number,
  db: number,
  floor: number,
  floorFromPreRoll: boolean,
): ChannelLevels {
  return {
    channel,
    peakDbfs: db,
    averageDbfs: db - 8,
    activeDbfs: db - 2,
    noiseFloorDbfs: floor,
    floorFromPreRoll,
    activeFraction: 0.8,
  }
}
