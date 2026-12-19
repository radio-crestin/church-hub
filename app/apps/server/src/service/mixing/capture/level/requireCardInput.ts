import { MixingInputError } from '../../console/mixingErrors'
import { computerInputDevice } from '../computerInputDevice'
import type { CaptureSetup } from '../types'

/** The setup's sound card, refused when it has no input numbered as the setup's mic channel. */
export async function requireCardInput(setup: CaptureSetup) {
  const device = await computerInputDevice(setup)
  const channel = setup.computer.inputChannel
  if (channel > device.inputs) {
    throw new MixingInputError(
      `${device.name} has ${device.inputs} input${device.inputs === 1 ? '' : 's'}: ${setup.name}'s input ${channel} isn't one of them. Save the setup with the input the mic is plugged into (capture_save_setup computer.inputChannel).`,
    )
  }
  return { device, sampleRate: setup.computer.sampleRate }
}
