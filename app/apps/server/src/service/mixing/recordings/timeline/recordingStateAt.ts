import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getSceneSchema, parseScene, selectScene } from '@church-hub/mixer-osc'

import { byTime } from './byTime'
import { changeLine } from './changeLine'
import { diffStates } from './diffStates'
import { requireTimeline } from './requireTimeline'
import { sceneAt } from './sceneAt'
import { sceneStripKey } from './sceneStripKey'
import { stateOverview } from './stateOverview'
import { stripFields } from './stripFields'
import type { Moment } from './types'
import { formatClock } from '../analysis/formatClock'
import { recordingDir } from '../recordingPaths'

/** Changes this close to the moment are listed with it. */
const AROUND_MS = 10_000

export interface StateOptions {
  /** Only these strips (`channel:5`, `bus:1`, `main`, or `ch/05`): their every field. */
  strips?: string[]
  /** Only these sections (`eq`, `dynamics`, `gate`, `mix`, `sends`…). */
  categories?: string[]
  /** Also save the state as a .scn file in the recording's folder and return its path (the caller may change files). */
  saveScn?: boolean
  /** Also return the state's .scn lines, writing nothing. */
  scene?: boolean
}

/** The console's state at a moment of a recording: what changed since the start, the strips asked for, the changes around it. */
export function recordingStateAt(
  recordingId: string,
  at: Moment,
  options: StateOptions = {},
) {
  const timeline = requireTimeline(recordingId)
  const { family } = timeline.state
  const scene = sceneAt(timeline, at)
  const strips = options.strips?.map((key) => sceneStripKey(family, key))
  const selected =
    strips?.length || options.categories?.length
      ? selectScene(scene.lines, { strips, categories: options.categories })
      : null
  let scnFile: string | undefined
  if (options.saveScn) {
    scnFile = join(
      recordingDir(recordingId),
      `mixer-at-${scene.atMs === null ? 'end' : Math.round(scene.atMs)}.scn`,
    )
    writeFileSync(scnFile, `${scene.lines.join('\n')}\n`)
  }
  const atMs = scene.atMs
  return {
    recordingId,
    family,
    at: atMs === null ? 'end' : formatClock(atMs),
    atMs,
    changesApplied: scene.applied,
    overview: stateOverview(scene.lines, family),
    changedSinceStart: diffStates(
      timeline.state.lines,
      scene.lines,
      getSceneSchema(family),
    ).map((d) => `${d.name}: ${d.aDisplay} → ${d.bDisplay}`),
    changesAround:
      atMs === null
        ? []
        : byTime(timeline.changes)
            .filter((c) => Math.abs(c.t - atMs) <= AROUND_MS)
            .map(changeLine),
    ...(selected && {
      strips: stripFields(selected, family, parseScene(scene.lines)),
    }),
    ...(scnFile && { scnFile }),
    ...(options.scene && { scene: scene.lines }),
  }
}
