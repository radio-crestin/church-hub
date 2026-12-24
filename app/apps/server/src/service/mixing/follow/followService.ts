import { randomUUID } from 'node:crypto'

import { applyAutomation } from './applyAutomation'
import { activeLayers, effectiveMix } from './effectiveMix'
import { followedValues } from './followedValues'
import { isFollowing } from './followingSwitch'
import { mixDifferences } from './mixDifferences'
import { rememberFollowed } from './rememberFollowed'
import { getServiceMoment } from './serviceMoment'
import type { EffectiveMixValue } from './types'
import { mixValueKey } from '../changes/mixValueKey'
import { getMixingStatus } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { mixScope } from '../console/mixScope'
import { mixParamAddress } from '../console/mixValueAddress'
import { mixingLogger } from '../logger'
import { sceneFamily } from '../scenes/sceneFamily'
import type { ConsoleKind } from '../types'

let running: Promise<void> | null = null
let nextReason: string | null = null

/** A value the console takes and a mix may apply on its own: never the console's setup (routing, +48V), which a person sets. */
function fitsConsole(kind: ConsoleKind, { value }: EffectiveMixValue) {
  try {
    const scope = mixScope(
      mixParamAddress(kind, value.target, value.param),
      sceneFamily(kind),
    )
    if (scope === 'routing' || scope === 'phantom') {
      mixingLogger.warn('Skipping a setup value a mix holds', { value })
      return false
    }
    return true
  } catch (error) {
    if (!(error instanceof MixingInputError)) throw error
    mixingLogger.debug('Skipping a value this mixer lacks', { value })
    return false
  }
}

async function followOnce(reason: string): Promise<void> {
  if (!isFollowing()) {
    followedValues.clear()
    return
  }
  const { state, console } = getMixingStatus()
  if (state !== 'connected' || !console) return
  const layers = activeLayers(getServiceMoment())
  const defaultKeys = new Set(
    layers
      .find((layer) => layer.scope === 'default')
      ?.values.map((value) => mixValueKey(value.target, value.param)),
  )
  const effective = new Map(
    [...effectiveMix(layers)].filter(([, entry]) =>
      fitsConsole(console.kind, entry),
    ),
  )
  const changes = await mixDifferences(effective, defaultKeys)
  if (changes.length === 0) {
    rememberFollowed(effective, changes, null)
    return
  }
  const result = await applyAutomation({
    changes,
    reason,
    groupId: randomUUID(),
  })
  rememberFollowed(effective, changes, result)
  mixingLogger.info('Following the service', {
    reason,
    applied: result.applied.length,
    skipped: result.skipped.length,
    failed: result.failed,
  })
}

async function drain(): Promise<void> {
  try {
    while (nextReason !== null) {
      const reason = nextReason
      nextReason = null
      await followOnce(reason).catch((error) =>
        mixingLogger.warn('Following the service failed', {
          reason,
          error: String(error),
        }),
      )
    }
  } finally {
    running = null
  }
}

/**
 * Brings the console to the effective mix of where the service is now
 * (default ← OBS scene ← song), writing only what this moment changes and
 * the console doesn't have yet, as one change group. Nothing while paused or with no mixer connected. Calls made
 * while one runs fold into one more run, with the latest reason.
 */
export function followService(reason: string): Promise<void> {
  nextReason = reason
  running ??= drain()
  return running
}
