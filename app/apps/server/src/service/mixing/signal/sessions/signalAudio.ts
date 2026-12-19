import { getSignalSession } from './getSignalSession'
import { encodeWav16 } from '../testSignal/encodeWav16'
import { generateSignal } from '../testSignal/generateSignal'
import { SIGNAL_DEFAULTS, type SignalSpec } from '../testSignal/signalKinds'

/** The last signals made, by their spec: a page asks again on every reload. */
const made = new Map<string, Uint8Array<ArrayBuffer>>()
const KEEP = 8

/** The session's signal as a WAV the phone plays, made when first asked for. */
export function signalAudio(id: string): Uint8Array<ArrayBuffer> {
  const spec: SignalSpec = getSignalSession(id).signal
  const key = JSON.stringify(spec)
  const cached = made.get(key)
  if (cached) return cached
  const sampleRate = spec.sampleRate ?? SIGNAL_DEFAULTS.sampleRate
  const wav = encodeWav16(generateSignal({ ...spec, sampleRate }), sampleRate)
  made.set(key, wav)
  if (made.size > KEEP) made.delete(made.keys().next().value as string)
  return wav
}
