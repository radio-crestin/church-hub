import type { BusPool } from './busPool'
import type { Draft } from './draft'
import { monitorBus } from './monitorBus'
import { monitorsOf } from './monitorsOf'
import type { BusPlan, SetupPerformer } from '../types'

/** In-ears are stereo (two buses) while the buses last; when they don't, in-ears go mono before anyone loses a mix. */
function stereoInEars(
  draft: Draft,
  performers: SetupPerformer[],
  free: number,
): Set<SetupPerformer> {
  const stereo = new Set(performers.filter((p) => p.monitor === 'iem'))
  for (const p of [...stereo].reverse()) {
    if (performers.length + stereo.size <= free) break
    stereo.delete(p)
    draft.warnings.push(
      `${p.name}'s in-ears get a mono mix: not enough buses for a stereo pair each.`,
    )
  }
  return stereo
}

/** One bus per monitor mix: the bus a performer gave first (kept), then the free buses, in-ears on odd/even pairs. */
export function planMonitors(draft: Draft, pool: BusPool): BusPlan[] {
  const performers = monitorsOf(draft)
  const buses: BusPlan[] = []
  for (const p of performers) {
    if (p.bus === undefined) continue
    if (!pool.take(p.bus)) {
      draft.warnings.push(
        `Bus ${p.bus} for ${p.name} is not free on this console.`,
      )
      continue
    }
    const stereo =
      p.monitor === 'iem' && p.bus % 2 === 1 && pool.take(p.bus + 1)
    buses.push(monitorBus(draft, p, p.bus, stereo))
  }
  const unwired = performers.filter((x) => x.bus === undefined)
  const stereo = stereoInEars(draft, unwired, pool.freeCount())
  const ordered = unwired.sort(
    (a, b) => Number(stereo.has(b)) - Number(stereo.has(a)),
  )
  for (const p of ordered) {
    const bus = pool.free(stereo.has(p))
    if (bus === undefined) {
      draft.warnings.push(
        `No bus left for ${p.name}'s monitor mix: they share another mix, or free a bus.`,
      )
      continue
    }
    buses.push(monitorBus(draft, p, bus, stereo.has(p)))
  }
  return buses
}
