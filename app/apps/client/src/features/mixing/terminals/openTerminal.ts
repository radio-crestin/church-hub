import { SELECTED_TERMINAL_KEY } from './constants'

/** Told when another session is chosen (useSelectedTerminal). */
export const OPEN_TERMINAL_EVENT = 'mixing:open-terminal'

/** Chooses the session the Agents view shows (from a playbook, a notice), even while it is open. */
export function openTerminal(id: string): void {
  localStorage.setItem(SELECTED_TERMINAL_KEY, id)
  window.dispatchEvent(new Event(OPEN_TERMINAL_EVENT))
}
