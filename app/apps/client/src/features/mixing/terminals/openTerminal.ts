import { SELECTED_TERMINAL_KEY } from './constants'

/** The event the Agents view listens to, to show the session asked for. */
export const OPEN_TERMINAL_EVENT = 'mixing:open-terminal'

/** Chooses the session the Agents view shows (from a playbook, a notice), even while it is open. */
export function openTerminal(id: string): void {
  localStorage.setItem(SELECTED_TERMINAL_KEY, id)
  window.dispatchEvent(new CustomEvent(OPEN_TERMINAL_EVENT, { detail: id }))
}
