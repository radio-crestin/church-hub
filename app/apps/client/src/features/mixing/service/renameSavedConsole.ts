import { mixingRequest } from './mixingRequest'
import type { SavedConsole } from '../types'

/** Gives a saved console a new name, keeping its address. */
export function renameSavedConsole({
  console: saved,
  name,
}: {
  console: SavedConsole
  name: string
}): Promise<SavedConsole> {
  const { kind, host, port } = saved
  return mixingRequest<SavedConsole>(
    `consoles/${encodeURIComponent(saved.id)}`,
    { kind, host, port, name },
    'PUT',
  )
}
