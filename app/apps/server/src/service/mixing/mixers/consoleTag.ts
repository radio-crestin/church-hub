import { type MixerTag, VIRTUAL_MIXER_ID } from './types'
import { listSavedConsoles } from '../consoles/listSavedConsoles'

/** The virtual mixer as changes and results name it. */
export const VIRTUAL_MIXER: MixerTag = {
  kind: 'virtual',
  id: VIRTUAL_MIXER_ID,
  name: 'Virtual mixer',
}

/** Names mixers by kind and id, reading the saved consoles once: for a page of changes. */
export function mixerNamer(): (
  kind: string,
  id: string | null,
) => MixerTag | null {
  const names = new Map(listSavedConsoles().map((c) => [c.id, c.name]))
  return (kind, id) => {
    if (kind === 'virtual') return VIRTUAL_MIXER
    if (!id) return null
    return { kind: 'console', id, name: names.get(id) ?? null }
  }
}

/** A mixer's tag by its kind and id: a console by its saved name (null once forgotten). */
export const mixerTag = (kind: string, id: string | null) =>
  mixerNamer()(kind, id)
