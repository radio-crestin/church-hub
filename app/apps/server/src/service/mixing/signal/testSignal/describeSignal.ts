import { definedOnly } from './generateSignal'
import { SIGNAL_DEFAULTS, type SignalSpec, VOICE_LEVEL } from './signalKinds'

/** A short description for the agent: what the signal covers. */
export function describeSignal(spec: SignalSpec): string {
  const s = { ...SIGNAL_DEFAULTS, ...definedOnly(spec) }
  switch (spec.kind) {
    case 'pink-noise':
      return `pink noise, ${s.seconds} s (equal energy per octave)`
    case 'sweep':
      return `log sweep ${s.fromHz}–${s.toHz} Hz, ${s.seconds} s`
    case 'tone':
      return `${s.hz} Hz tone, ${s.seconds} s`
    case 'voice':
      return `voice, ${s.seconds} s (about 100 Hz–5 kHz, like speech; levelled to about ${VOICE_LEVEL.rmsDbfs} dBFS RMS so a phone plays it loudly without distorting)`
    case 'voice-synthetic':
      return `raw synthetic voice, ${s.seconds} s (about 100 Hz–5 kHz, un-levelled)`
  }
}
