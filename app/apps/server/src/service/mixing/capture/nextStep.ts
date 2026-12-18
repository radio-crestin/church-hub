import type { CaptureSetup } from './types'

/** What to do next with a setup. */
export function nextStep(setup: CaptureSetup): string {
  if (setup.route === 'mixer' && !setup.mixer?.configuredAt) {
    return 'Run capture_configure_mixer_input (tell the user before phantom power goes on), then capture_level_check; capture_restore_mixer_input when the measurements are done.'
  }
  if (setup.route === 'mixer' && setup.lastLevelCheck?.verdict !== 'ok') {
    return 'Run capture_level_check while the user talks or claps at the mic (or a speaker plays quiet pink noise).'
  }
  return 'Ready to measure.'
}
