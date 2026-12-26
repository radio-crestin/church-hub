import { findSavedConsole } from '../../consoles/findSavedConsole'
import { virtualTag } from '../consoleTag'
import type { MixerRef, MixerTag } from '../types'
import { findVirtualMixer } from '../virtual/findVirtualMixer'

/** A mixer this computer knows, connected or not: a saved console, or a virtual mixer; throws MixingInputError. */
export function findMixer(ref: MixerRef): MixerTag {
  if (ref.kind === 'virtual') return virtualTag(findVirtualMixer(ref.id))
  const saved = findSavedConsole(ref.id)
  return { kind: 'console', id: saved.id, name: saved.name }
}
