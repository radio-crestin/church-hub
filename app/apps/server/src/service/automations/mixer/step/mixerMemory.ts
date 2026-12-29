import type { MixerMemory } from './types'
import type { MixerRef } from '../../../mixing/mixers/types'

const memories = new Map<string, MixerMemory>()

const memoryKey = ({ kind, id }: MixerRef) => `${kind}:${id}`

export function mixerMemory(mixer: MixerRef): MixerMemory {
  const key = memoryKey(mixer)
  const memory = memories.get(key) ?? {
    active: [],
    set: new Map(),
    before: new Map(),
    resets: new Map(),
  }
  memories.set(key, memory)
  return memory
}

/** The console disconnected: another one, or the same one changed while away, starts afresh. */
export function forgetConsoles(): void {
  for (const key of memories.keys()) {
    if (key.startsWith('console:')) memories.delete(key)
  }
}

/** While paused, people mix by hand: when it goes on, each value that applies is written again. */
export function forgetStamps(): void {
  for (const { set } of memories.values()) {
    for (const value of set.values()) value.stamp = ''
  }
}
