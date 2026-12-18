import { findPerformer } from '../../performers'
import type { Stage } from '../../stage'
import { type SceneRead, textOf } from '../mixer/sceneReader'
import { LIMITS } from '../planner/modelLimits'
import { busStrip } from '../planner/stripPaths'
import type { ConsoleModel, SetupPerformer } from '../types'

const MONITOR_NAME = /\b(mon|monitor|wedge|wdg|iem|ears?|in-?ear)\b/i

/** Buses the console names as monitor mixes ("Mon Vox", "Drum IEM"); two neighbours with one name are a stereo in-ear pair. */
function monitorsFromScene(
  read: SceneRead,
  model: ConsoleModel,
): SetupPerformer[] {
  const count = LIMITS[model].buses
  const name = (bus: number) =>
    textOf(read(`/${busStrip(model, bus)}/config/name`))
  const monitors: SetupPerformer[] = []
  for (let bus = 1; bus <= count; bus++) {
    const own = name(bus)
    if (!MONITOR_NAME.test(own)) continue
    const pair = bus % 2 === 1 && name(bus + 1) === own
    monitors.push({ name: own, monitor: pair ? 'iem' : 'wedge', bus })
    if (pair) bus++
  }
  return monitors
}

/**
 * Who gets a monitor mix when the caller doesn't say: the performers on the
 * stage with their monitors, else a wedge for each singer source, else the
 * console's own monitor buses.
 */
export function defaultPerformers(
  stage: Stage,
  read: SceneRead,
  model: ConsoleModel,
): SetupPerformer[] {
  const linked = stage.performers.flatMap((l) => {
    const p = findPerformer(l.performerId)
    return p ? [p] : []
  })
  if (linked.length)
    return linked.map((p) => ({
      name: p.name,
      monitor: p.monitor.kind ?? 'wedge',
      ...(p.monitor.bus && { bus: p.monitor.bus }),
    }))
  const singers = stage.sources.filter((s) => s.kind === 'vocalist')
  if (singers.length)
    return singers.map((s) => ({ name: s.name, monitor: 'wedge' }))
  return monitorsFromScene(read, model)
}
