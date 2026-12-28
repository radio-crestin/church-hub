import { type MixerTag, VIRTUAL_MIXER_ID } from './types'
import { readVirtualMixers } from './virtual/store/readVirtualMixers'
import type { VirtualMixerSaved } from './virtual/types'
import { listSavedConsoles } from '../consoles/listSavedConsoles'

/** What the ready-made virtual mixer is called until it is renamed (the app shows it in the reader's language). */
export const VIRTUAL_MIXER_NAME = 'Virtual mixer'

/** The ready-made virtual mixer, which also stands for the console's Host FX in changes and results. */
export const VIRTUAL_MIXER: MixerTag = {
  kind: 'virtual',
  id: VIRTUAL_MIXER_ID,
  name: VIRTUAL_MIXER_NAME,
}

/** A virtual mixer as changes and results name it. */
export const virtualTag = ({ id, name }: VirtualMixerSaved) => ({
  kind: 'virtual' as const,
  id,
  name: name ?? VIRTUAL_MIXER_NAME,
})

/** Names mixers by kind and id, reading the saved ones once: for a page of changes. */
export function mixerNamer(): (
  kind: string,
  id: string | null,
) => MixerTag | null {
  const consoles = new Map(listSavedConsoles().map((c) => [c.id, c.name]))
  const virtuals = new Map(
    readVirtualMixers().mixers.map((m) => [m.id, virtualTag(m).name]),
  )
  return (kind, id) => {
    if (!id) return null
    return kind === 'virtual'
      ? { kind, id, name: virtuals.get(id) ?? null }
      : { kind: 'console', id, name: consoles.get(id) ?? null }
  }
}

/** A mixer's tag by its kind and id, with its saved name (null once it was removed). */
export const mixerTag = (kind: string, id: string | null) =>
  mixerNamer()(kind, id)
