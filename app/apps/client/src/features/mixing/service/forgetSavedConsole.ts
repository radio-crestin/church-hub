import { mixingRequest } from './mixingRequest'

/** Forgets a saved console; the connected one is disconnected first. */
export function forgetSavedConsole(id: string): Promise<unknown> {
  return mixingRequest(
    `consoles/${encodeURIComponent(id)}`,
    undefined,
    'DELETE',
  )
}
