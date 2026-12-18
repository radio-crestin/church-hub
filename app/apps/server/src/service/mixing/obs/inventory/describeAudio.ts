import { KIND_NAMES } from './inputKinds'
import { useText } from './useText'
import type { ObsAudioInput } from '../types'

/** `mixer_asio (ASIO, X-AIR ASIO Driver): on program, visible in Live, offset +200 ms`. */
export function describeAudio(a: ObsAudioInput, scenes: string[]): string {
  const kind = a.kind.replace(/_v\d+$/, '')
  const offset =
    a.syncOffsetMs > 0 ? `+${a.syncOffsetMs}` : String(a.syncOffsetMs)
  const what = [KIND_NAMES[kind] ?? kind, a.device].filter(Boolean).join(', ')
  return `${a.name} (${what}): ${useText(a, scenes)}, offset ${offset} ms`
}
