import { interfaceLevelAdvice } from './interfaceLevelAdvice'
import type { InputCheck } from '../../signal/levels/types'
import type { CaptureSetup } from '../types'

/** What to do about a measurement mic's level, in the order an engineer checks. */
export function levelAdvice(check: InputCheck, setup: CaptureSetup): string {
  if (setup.route === 'usb-interface') return interfaceLevelAdvice(check, setup)
  if (check.louderOn !== undefined) {
    return `Nothing on Ch ${check.channel} while Ch ${check.louderOn} is loud: the mic is plugged into another input than In ${setup.mixer?.input}, or the input is patched to another channel.`
  }
  switch (check.verdict) {
    case 'no-signal':
      return `Nothing is coming in: is the mic plugged into In ${setup.mixer?.input}, ${setup.mic.needsPhantom ? 'is phantom power on (capture_configure_mixer_input phantom: true), ' : ''}and is someone talking or clapping at it?`
    case 'unsteady':
      return 'The sound came and went: talk or clap steadily at the mic (or play pink noise) for the whole check.'
    case 'too-low':
    case 'low':
      return 'Quiet: raise the preamp gain (suggestedGainDb, with capture_configure_mixer_input gainDb).'
    case 'ok':
      return 'Good level for measuring.'
    case 'hot':
      return 'Loud: lower the preamp gain (suggestedGainDb) so a sweep has headroom.'
    case 'clipping':
      return 'It clips: lower the preamp gain (suggestedGainDb) before measuring.'
  }
}
