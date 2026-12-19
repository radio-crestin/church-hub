import { connectMixer } from './connectMixer'
import { getActiveConsole } from './getActiveConsole'
import { findSavedConsole } from '../consoles/findSavedConsole'
import { sameAddress } from '../consoles/sameAddress'
import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'
import { parseSoloLoop } from '../soloLoop/parseSoloLoop'

export type ConsoleEdit = Partial<Omit<SavedConsole, 'id' | 'soloLoop'>> & {
  /** The solo loop as given (checked here); null removes it, undefined keeps it. */
  soloLoop?: unknown
}

/**
 * Renames a saved console, changes its address or sets its solo loop. The
 * chosen console moved to a new address connects there, now and at every
 * start. AI Mixing: device_update.
 */
export async function updateConsole(
  id: string,
  { soloLoop, ...edit }: ConsoleEdit,
): Promise<SavedConsole> {
  const was = findSavedConsole(id)
  const wasChosen = getActiveConsole().console?.id === id
  const kind = edit.kind ?? was.kind
  const { soloLoop: kept, ...rest } = { ...was, ...edit }
  const loop =
    soloLoop === undefined
      ? kept && parseSoloLoop(kind, kept)
      : soloLoop === null
        ? undefined
        : parseSoloLoop(kind, soloLoop)
  const saved = upsertSavedConsole({
    ...rest,
    id,
    ...(loop && { soloLoop: loop }),
  })
  if (wasChosen && !sameAddress(was, saved)) await connectMixer({ id })
  return saved
}
