import { mixingRequest } from './mixingRequest'
import type { SavedConsole, SoloLoop } from '../types'

/** Sets a saved console's solo loop (null removes it), keeping its name and address. */
export function saveSoloLoop({
  console: saved,
  soloLoop,
}: {
  console: SavedConsole
  soloLoop: SoloLoop | null
}): Promise<SavedConsole> {
  const { kind, host, port, name } = saved
  return mixingRequest<SavedConsole>(
    `consoles/${encodeURIComponent(saved.id)}`,
    { kind, host, port, name, soloLoop },
    'PUT',
  )
}
