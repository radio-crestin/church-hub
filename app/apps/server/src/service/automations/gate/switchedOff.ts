import { readList } from './readList'
import { saveList } from './saveList'

/**
 * The automations switched off on this computer that have no switch of their
 * own where they are kept (a presentation's start, a scene per kind of
 * content), by key: turning one off keeps what it was set to.
 */
const KEY = 'automations_off'

export const readSwitchedOff = () => new Set(readList(KEY))

export function saveSwitchedOff(key: string, off: boolean): void {
  const keys = readSwitchedOff()
  if (keys.has(key) === off) return
  if (off) keys.add(key)
  else keys.delete(key)
  saveList(KEY, [...keys])
}
