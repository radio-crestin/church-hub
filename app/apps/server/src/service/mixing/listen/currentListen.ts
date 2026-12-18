import type { ListenSession } from './types'
import { currentSession } from '../console/consoleConnection'

let listening: ListenSession | null = null

/** The listen on now, while its console is still the connected one. */
export function currentListen(): ListenSession | null {
  if (listening && listening.session !== currentSession()) listening = null
  return listening
}

export function setCurrentListen(next: ListenSession | null): void {
  listening = next
}
