import type { InputCheck } from '../../signal/levels/types'
import type { CaptureSetup } from '../types'

/** What to do about a measurement mic's level on an audio interface, whose gain and phantom are set by hand. */
export function interfaceLevelAdvice(
  check: InputCheck,
  setup: CaptureSetup,
): string {
  const where = `input ${setup.computer.inputChannel} of ${setup.computer.inputDevice}`
  const change = Math.abs(check.suggestedTrimDb ?? 0)
  switch (check.verdict) {
    case 'no-signal':
      return `Nothing is coming in on ${where}: is the mic plugged into that input, ${setup.mic.needsPhantom ? "is the interface's phantom power (48V) on, " : ''}is its gain up, and is someone talking or clapping at it?`
    case 'unsteady':
      return 'The sound came and went: talk or clap steadily at the mic (or play pink noise) for the whole check.'
    case 'too-low':
    case 'low':
      return `Quiet: turn the gain of ${where} up about ${change} dB, on the interface.`
    case 'ok':
      return 'Good level for measuring.'
    case 'hot':
      return `Loud: turn the gain of ${where} down about ${change} dB, on the interface, so a sweep has headroom.`
    case 'clipping':
      return `It clips: turn the gain of ${where} down about ${change} dB, on the interface, before measuring.`
  }
}
