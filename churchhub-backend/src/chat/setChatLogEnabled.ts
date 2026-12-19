import type { SyncStore } from '../sync/state/ChurchState'
import { updateChurch } from '../sync/state/updateChurch'

/** Turns the church's chat log on or off; whether it was on before (404 for no such church). */
export async function setChatLogEnabled(
  store: SyncStore,
  churchId: string,
  enabled: boolean
): Promise<{ before: boolean; after: boolean }> {
  const { result } = await updateChurch(store, churchId, async (state) => {
    const before = state.chatLog === true
    if (before === enabled) return null
    return { next: { ...state, chatLog: enabled }, result: before }
  })
  return { before: result ?? enabled, after: enabled }
}
