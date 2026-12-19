import { findSavedConsole } from '../../consoles/findSavedConsole'
import { VIRTUAL_MIXER } from '../consoleTag'
import type { MixerRef, MixerTag } from '../types'

/** A mixer this computer knows, connected or not: a saved console, or the virtual mixer; throws MixingInputError. */
export function findMixer(ref: MixerRef): MixerTag {
  if (ref.kind === 'virtual') return VIRTUAL_MIXER
  const saved = findSavedConsole(ref.id)
  return { kind: 'console', id: saved.id, name: saved.name }
}
