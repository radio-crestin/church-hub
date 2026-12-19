import { computerInputDevice } from '../../capture/computerInputDevice'
import type { CaptureSetup } from '../../capture/types'
import { MixingInputError } from '../../console/mixingErrors'

/**
 * The audio process's device the setup sweeps on: its input card, which
 * must play the sweep too, so the recording starts with the stimulus.
 */
export async function resolveSweepDevice(setup: CaptureSetup): Promise<string> {
  const { inputDevice, outputDevice } = setup.computer
  if (outputDevice && outputDevice !== inputDevice) {
    throw new MixingInputError(
      `${setup.name} plays on ${outputDevice} and records on ${inputDevice}: a sweep plays and records on one sound card, so its recording starts with the stimulus. Use one card for both.`,
    )
  }
  return (await computerInputDevice(setup)).id
}
