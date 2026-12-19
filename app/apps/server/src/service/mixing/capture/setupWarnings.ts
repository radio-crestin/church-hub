import { setupNameWarnings } from './setupNameWarnings'
import type { CaptureSetup } from './types'

/** What may make a setup's measurements wrong or silent. */
export function setupWarnings(setup: CaptureSetup): string[] {
  const { mic, mixer, computer } = setup
  return [
    ...setupNameWarnings(setup),
    ...(mixer && mic.needsPhantom && !mixer.phantom
      ? [`${mic.name} needs phantom power: it is silent without it.`]
      : []),
    ...(setup.route === 'mixer' && mic.connection === 'usb'
      ? [`${mic.name} is a USB mic: use the usb-interface route.`]
      : []),
    ...(computer.outputDevice && computer.outputDevice !== computer.inputDevice
      ? [
          'Playback and capture use different devices: arrival times between runs are not sample-accurate, so delay suggestions are less reliable.',
        ]
      : []),
    ...(setup.calibration
      ? []
      : [
          'No calibration: treat results above ~5 kHz as approximate (add the mic’s calibration with capture_save_setup).',
        ]),
  ]
}
