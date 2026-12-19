import { consoleName } from './consoleName'
import type { Draft } from './draft'
import type { BusPlan, SetupPerformer } from '../types'

const MONITOR_WORD = /\b(mon|monitor|wedge|wdg|iem|ears?)\b/i

/**
 * A performer's monitor mix. On a bus they gave, the mix they hear now stays
 * (keepSends, default) and so does the bus's name; a compressor already on
 * the bus stays instead of the plan's limiter.
 */
export function monitorBus(
  draft: Draft,
  p: SetupPerformer,
  bus: number,
  stereo: boolean,
): BusPlan {
  const existing = p.bus === bus
  const now = draft.now?.buses.find((b) => b.bus === bus)
  const keptName = draft.keep.buses && now?.name ? now.name : undefined
  const keepSends = existing && (p.keepSends ?? true)
  const hears = p.hears?.filter((name) => name !== p.name) ?? []
  const who = hears.length ? `${p.name} and ${hears.join(', ')}` : p.name
  const suffix = p.monitor === 'iem' ? 'IEM' : 'Wdg'
  const name =
    keptName ??
    consoleName(
      p.name.length > 8 || MONITOR_WORD.test(p.name)
        ? p.name
        : `${p.name} ${suffix}`,
    )
  return {
    bus,
    name,
    kind: 'monitor',
    stereo,
    tap: 'PRE',
    color: 'YEi',
    performer: p.name,
    monitor: p.monitor,
    ...(existing && { existing }),
    ...(hears.length && { hears }),
    ...(keepSends && { keepSends }),
    ...(keptName && { keepName: true }),
    ...(now?.compOn && { keepComp: true }),
    why: `${who}'s ${p.monitor === 'iem' ? 'in-ear mix (stereo, so it can be panned like the stage)' : 'wedge'}: pre-fader, so moving the front-of-house faders never changes what they hear${keepSends ? '; the mix they hear now stays as it is (its sends are not touched)' : ''}${keptName ? `; keeps its name "${keptName}"` : ''}`,
  }
}
