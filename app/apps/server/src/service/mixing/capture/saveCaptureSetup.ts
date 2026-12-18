import { findCaptureSetup } from './findCaptureSetup'
import { getCaptureSetup } from './getCaptureSetup'
import { newCaptureSetupId } from './newCaptureSetupId'
import type { CaptureMixerInput, CaptureSetup } from './types'
import { upsertCaptureSetup } from './upsertCaptureSetup'
import { MixingInputError } from '../console/mixingErrors'
import { slugify } from '../rooms/slugify'

export type CaptureSetupInput = Omit<
  CaptureSetup,
  'id' | 'previousNames' | 'lastLevelCheck' | 'createdAt' | 'updatedAt'
>

const ROUTING: (keyof CaptureMixerInput)[] = [
  'consoleId',
  'input',
  'channel',
  'usbChannel',
  'phantom',
  'gainDb',
]

/**
 * The new mixer input, keeping what configuring the old one left: its change
 * sets (the restore undoes them), and `configuredAt` while nothing changed.
 */
function keptMixer(
  given: CaptureMixerInput,
  old: CaptureMixerInput | undefined,
): CaptureMixerInput {
  const same = old && ROUTING.every((key) => old[key] === given[key])
  return {
    ...given,
    ...(same && old.configuredAt && { configuredAt: old.configuredAt }),
    ...(old?.changeGroups?.length && { changeGroups: old.changeGroups }),
  }
}

/**
 * Saves a setup. With `setupId`: updates that setup, its name too (a
 * rename; the old name keeps finding it), and the id stays. Without: the
 * setup with that name is updated, else a new one gets an id from the mic
 * and the route. A setup whose console input is still configured keeps its
 * mixer route until it is restored.
 */
export function saveCaptureSetup(
  input: CaptureSetupInput,
  setupId?: string,
): CaptureSetup {
  const existing =
    setupId !== undefined
      ? getCaptureSetup(setupId)
      : findCaptureSetup(input.name)
  if (existing?.mixer?.changeGroups?.length && !input.mixer) {
    throw new MixingInputError(
      `${existing.name} still has its console input configured: put it back first (capture_restore_mixer_input)`,
    )
  }
  const renamed = existing && existing.name !== input.name
  const previousNames = [
    ...new Set([
      ...(existing?.previousNames ?? []),
      ...(renamed ? [existing.name] : []),
    ]),
  ].filter((name) => slugify(name) !== slugify(input.name))
  const now = new Date().toISOString()
  return upsertCaptureSetup({
    ...input,
    ...(input.mixer && { mixer: keptMixer(input.mixer, existing?.mixer) }),
    id: existing?.id ?? newCaptureSetupId(input.mic.name, input.route),
    previousNames,
    ...(existing?.lastLevelCheck && {
      lastLevelCheck: existing.lastLevelCheck,
    }),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  })
}
