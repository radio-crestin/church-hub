import { z } from 'zod'

import { planMicInput } from '../../capture/mixer/planMicInput'
import { setupConsole } from '../../capture/mixer/setupConsole'
import { nextStep } from '../../capture/nextStep'
import { saveCaptureSetup } from '../../capture/saveCaptureSetup'
import {
  captureMicInput,
  computerAudioInput,
  micCalibrationInput,
  mixerInputInput,
} from '../../capture/schemas'
import { setupWarnings } from '../../capture/setupWarnings'
import type { CaptureMixerInput } from '../../capture/types'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

type MixerGiven = z.infer<typeof mixerInputInput>

/** The console input as stored: on the chosen console, phantom as the mic needs by default. */
function mixerInputOf(
  given: MixerGiven,
  needsPhantom: boolean,
): CaptureMixerInput {
  const { deviceId, phantom, ...rest } = given
  const chosen = setupConsole(deviceId)
  return {
    ...rest,
    consoleId: chosen.id,
    kind: chosen.kind,
    phantom: phantom ?? needsPhantom,
  }
}

export const captureSaveSetupTool = defineTool({
  name: 'capture_save_setup',
  description:
    'Save how the computer hears a measurement mic. Route "mixer": the mic is in a console input and the console\'s USB audio carries it to the computer (then run capture_configure_mixer_input). Route "usb-interface": the mic is in an audio interface (or is a USB mic); phantom and gain are set by hand on it. A new setup gets a stable id from the mic and route ("behringer-ecm8000-mixer"); calling it again with the same name, or with setupId, updates it, and setupId with a new name renames it (the id stays, the old name still finds it). Name it for the mic and route, not for channel numbers: those are in its fields and can change.',
  input: z.object({
    setupId: z
      .string()
      .optional()
      .describe('Update (or rename) this setup: its id or a name it had'),
    name: z.string().min(1).describe('"Measurement mic through the XR18"'),
    mic: captureMicInput,
    calibration: micCalibrationInput.optional(),
    route: z
      .enum(['mixer', 'usb-interface'])
      .describe(
        'Through a console input, or through an audio interface (a USB mic too)',
      ),
    mixer: mixerInputInput.optional(),
    computer: computerAudioInput,
    interfaceNotes: z
      .string()
      .optional()
      .describe(
        'Route "usb-interface": which input, where phantom and gain are set',
      ),
  }),
  permission: 'mixing.setup',
  run: ({ setupId, mixer: given, computer, ...input }) => {
    if ((input.route === 'mixer') !== (given !== undefined)) {
      throw new MixingInputError(
        input.route === 'mixer'
          ? 'Route "mixer" needs `mixer`: the console input the mic is plugged into'
          : 'Route "usb-interface" takes no `mixer`',
      )
    }
    const mixer = given && mixerInputOf(given, input.mic.needsPhantom)
    // Checks the input, channel and USB channel against the console too.
    const plan = mixer && planMicInput(mixer)
    const inputChannel = computer.inputChannel ?? plan?.usbChannel
    if (inputChannel === undefined) {
      throw new MixingInputError(
        'Route "usb-interface" needs computer.inputChannel: the device channel carrying the mic',
      )
    }
    const setup = saveCaptureSetup(
      {
        ...input,
        ...(mixer && { mixer }),
        computer: { ...computer, inputChannel },
      },
      setupId,
    )
    return { setup, warnings: setupWarnings(setup), next: nextStep(setup) }
  },
})
