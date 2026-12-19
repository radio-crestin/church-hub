import { onMixingEvent } from '../mixingEvents'

/** The steps kept: a `since` older than these gets every strip again (`full`). */
const KEPT_STEPS = 500

interface SceneStep {
  version: number
  stripIds: string[]
  targets: string[]
}

/** What changed after a version: the strips' ids and the other targets, or `full` when that version is no longer kept. */
export interface SceneChanges {
  version: number
  full: boolean
  stripIds: string[]
  targets: string[]
}

let version = 0
const steps: SceneStep[] = []

onMixingEvent((event) => {
  if (event.type !== 'strips' && event.type !== 'params') return
  version += 1
  steps.push({
    version,
    stripIds: event.type === 'strips' ? event.strips.map((s) => s.id) : [],
    targets: event.type === 'params' ? event.targets : [],
  })
  if (steps.length > KEPT_STEPS) steps.shift()
})

/** The console state's version now: it goes up with every change the console reports (osc_get_scene, osc_watch_scene). */
export function sceneVersion(): number {
  return version
}

/**
 * What changed after `since`: the strips and other targets, or `full` when
 * `since` is older than the kept steps or from before a restart (a version
 * above the current one). AI Mixing: LiveScene.changesSince.
 */
export function sceneChangesSince(since: number): SceneChanges {
  const oldest = steps[0]?.version ?? version + 1
  const full = since > version || since < oldest - 1
  const after = steps.filter((step) => step.version > since)
  return {
    version,
    full,
    stripIds: full ? [] : [...new Set(after.flatMap((s) => s.stripIds))],
    targets: full ? [] : [...new Set(after.flatMap((s) => s.targets))],
  }
}
