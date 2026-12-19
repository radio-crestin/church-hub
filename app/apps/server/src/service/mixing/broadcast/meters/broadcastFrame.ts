import type { LevelsFrame } from '../../meters/types'
import { nodeKey } from '../config/nodeKey'
import type { BroadcastNode } from '../types'

/** The engine's `broadcast.meters` event: peaks since the last one (linear), insert meters, loudness. */
export interface EngineBroadcastMeters {
  channels: { in: number; out: number; onAir: boolean }[]
  groups: [number, number][]
  fx: [number, number][]
  master: [number, number]
  inserts: { node: BroadcastNode; insert: string; reduction?: number }[]
  loudness: { m: number; s: number; i: number; lra: number; tp: number }
}

/** The quietest a meter shows, as the console's do. */
const FLOOR_DB = -90

const dbfs = (peak: number) =>
  peak > 0
    ? Math.max(FLOOR_DB, Math.round(20 * Math.log10(peak) * 10) / 10)
    : FLOOR_DB

const shown = (lufs: number) =>
  Number.isFinite(lufs) ? Math.round(lufs * 10) / 10 : FLOOR_DB

/**
 * The broadcast mix's meters as a levels frame, keyed as its desk reads
 * them: `broadcast:ch:<i>:in` and `:out`, `broadcast:grp:<i>`, `:fx:<i>` and
 * `:master` (left and right) in dBFS; an insert's gain reduction under
 * `broadcast:<node>:<insert>`; the loudness as `broadcast:lufs:m|s|i`,
 * `broadcast:lra` and `broadcast:tp`.
 */
export function broadcastFrame(meters: EngineBroadcastMeters): LevelsFrame {
  const frame: LevelsFrame = { levels: {}, gr: {} }
  const { levels } = frame
  meters.channels.forEach((c, i) => {
    levels[`broadcast:ch:${i}:in`] = dbfs(c.in)
    levels[`broadcast:ch:${i}:out`] = dbfs(c.out)
  })
  const stereo = ([l, r]: [number, number]): [number, number] => [
    dbfs(l),
    dbfs(r),
  ]
  meters.groups.forEach((g, i) => {
    levels[`broadcast:grp:${i}`] = stereo(g)
  })
  meters.fx.forEach((f, i) => {
    levels[`broadcast:fx:${i}`] = stereo(f)
  })
  levels['broadcast:master'] = stereo(meters.master)
  for (const insert of meters.inserts) {
    if (insert.reduction === undefined) continue
    frame.gr[`broadcast:${nodeKey(insert.node)}:${insert.insert}`] = {
      comp: -insert.reduction,
    }
  }
  const { m, s, i, lra, tp } = meters.loudness
  levels['broadcast:lufs:m'] = shown(m)
  levels['broadcast:lufs:s'] = shown(s)
  levels['broadcast:lufs:i'] = shown(i)
  levels['broadcast:lra'] = Math.round(lra * 10) / 10
  levels['broadcast:tp'] = shown(tp)
  return frame
}
