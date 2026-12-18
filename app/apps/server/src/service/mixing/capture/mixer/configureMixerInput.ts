import { planMicInput } from './planMicInput'
import { requireSetupConsole } from './requireSetupConsole'
import type { MicInputStep } from './types'
import { applyTracked } from '../../changes/applyTracked'
import { getPreacherChannel } from '../../changes/guard/preacherChannel'
import { sameMixValue } from '../../changes/undo/sameMixValue'
import { MixingInputError } from '../../console/mixingErrors'
import { readMixValues } from '../../console/readMixValues'
import { refuseDuringService } from '../../measure/live/refuseDuringService'
import { refuseClaimedRouting } from '../../measure/routing/refuseClaimedRouting'
import type { MixWriter } from '../../tools/types'
import type { MixParamValue, MixValue } from '../../types'
import { getCaptureSetup } from '../getCaptureSetup'
import type { CaptureMixerInput } from '../types'
import { upsertCaptureSetup } from '../upsertCaptureSetup'

export interface ConfigureOptions {
  gainDb?: number
  phantom?: boolean
  dryRun: boolean
  /** The user agreed to the phantom power and gain an agent writes. */
  userAgreed: boolean
  /** The user confirmed configuring while the service is streamed or recorded. */
  allowWhileLive: boolean
}

const asChange = (step: MicInputStep): MixValue => ({
  target: { kind: 'console' },
  param: step.address,
  value: step.value,
})

/** Phantom power and preamp gain: what an agent writes only once the user agreed. */
const isHeadamp = (step: MicInputStep) =>
  /^\/headamp\/\d+\/(phantom|gain)$/.test(step.address)

const describeHeadamp = (step: MicInputStep) =>
  step.address.endsWith('/phantom')
    ? `phantom power ${step.value ? 'on' : 'off'}`
    : `the preamp gain to ${step.value} dB`

/** The steps the console doesn't hold yet. */
async function notInPlace(steps: MicInputStep[]): Promise<MicInputStep[]> {
  const now = await readMixValues(steps.map(asChange))
  return steps.filter(
    (step, i) => !sameMixValue(now[i] as MixParamValue, step.value),
  )
}

/**
 * Makes a "mixer" setup's console input a measurement-mic input
 * (planMicInput), as one change set through the change log: logged with who
 * and why, and undone by capture_restore_mixer_input. Only what differs is
 * written. The setup is the user's saved setting, so the protected and step
 * checks don't apply (an X Air send goes to -∞ at once); the operator's
 * locks and the rate limit do, and the preacher's channel is never taken.
 * Never over a Host FX slot's or a monitor's routing (refuseClaimedRouting),
 * nor during a live service unless the user allows it; an agent writes
 * phantom power and gain only once the user agreed.
 * Read back afterwards: verified when the console holds every value.
 */
export async function configureMixerInput(
  setupId: string,
  options: ConfigureOptions,
  writer: MixWriter,
) {
  const setup = getCaptureSetup(setupId)
  if (setup.route !== 'mixer' || !setup.mixer) {
    throw new MixingInputError(
      `${setup.name} uses the ${setup.route} route: phantom and gain are set by hand on the interface`,
    )
  }
  const mixer: CaptureMixerInput = {
    ...setup.mixer,
    ...(options.gainDb !== undefined && { gainDb: options.gainDb }),
    ...(options.phantom !== undefined && { phantom: options.phantom }),
  }
  requireSetupConsole(mixer)
  const plan = planMicInput(mixer)
  if (plan.channel === getPreacherChannel()) {
    throw new MixingInputError(
      `Ch ${plan.channel} is the preacher's channel: plug the measurement mic into another input`,
    )
  }
  const steps = await notInPlace(plan.steps)
  if (options.dryRun) {
    return {
      dryRun: true,
      ...plan,
      steps,
      inPlace: plan.steps.length - steps.length,
    }
  }
  await refuseDuringService(
    'Setting up the measurement mic',
    options.allowWhileLive,
  )
  refuseClaimedRouting(mixer.consoleId, steps)
  const headamp = steps.filter(isHeadamp)
  if (writer.source === 'ai' && headamp.length > 0 && !options.userAgreed) {
    throw new MixingInputError(
      `Ask the user first: this sets ${headamp.map(describeHeadamp).join(' and ')} on input ${plan.input} (phantom power can damage a mic or a device that doesn't take it; a high gain is loud in the PA). Once they agree, pass userAgreed: true`,
    )
  }
  const result =
    steps.length > 0
      ? await applyTracked({
          ...writer,
          reason: writer.reason ?? `Measurement mic: ${setup.name}`,
          userRule: true,
          changes: steps.map(asChange),
        })
      : null
  const unverified = await notInPlace(plan.steps)
  const verified = unverified.length === 0
  const changeGroups = [
    ...(mixer.changeGroups ?? []),
    ...(result && result.applied.length > 0 ? [result.groupId] : []),
  ]
  const saved = upsertCaptureSetup({
    ...setup,
    mixer: {
      ...mixer,
      channel: plan.channel,
      usbChannel: plan.usbChannel,
      configuredAt: verified ? new Date().toISOString() : undefined,
      ...(changeGroups.length > 0 && { changeGroups }),
    },
    computer: { ...setup.computer, inputChannel: plan.usbChannel },
    updatedAt: new Date().toISOString(),
  })
  return {
    verified,
    channel: plan.channel,
    usbChannel: plan.usbChannel,
    ...(result && {
      groupId: result.groupId,
      applied: result.applied,
      skipped: result.skipped,
      failed: result.failed,
    }),
    ...(!verified && { notInPlace: unverified }),
    notes: plan.notes,
    setup: saved,
    next: verified
      ? 'The mic reaches the computer on the USB channel above. Run capture_restore_mixer_input when the measurements are done.'
      : 'Some values are not on the console (skipped: the operator holds them or the rate limit; failed: the console refused): see notInPlace, then run this again.',
  }
}
