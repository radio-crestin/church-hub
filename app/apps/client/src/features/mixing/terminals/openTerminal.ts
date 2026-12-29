import { SELECTED_TERMINAL_KEY } from './constants'

/** Told when another session is chosen (useSelectedTerminal) or one is opened (useTerminalOpened). */
export const OPEN_TERMINAL_EVENT = 'mixing:open-terminal'

let opened = 0

/** How often a session was opened from outside the Agents view since the app started. */
export const timesTerminalOpened = () => opened

/** Chooses the session the Agents view shows. */
export function selectTerminal(id: string): void {
  localStorage.setItem(SELECTED_TERMINAL_KEY, id)
  window.dispatchEvent(new Event(OPEN_TERMINAL_EVENT))
}

/** Opens a session (from a playbook, a notice): the Agents view shows it, also where a phone had another tab open. */
export function openTerminal(id: string): void {
  opened++
  selectTerminal(id)
}
