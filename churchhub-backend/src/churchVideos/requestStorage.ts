import type { ChurchState, SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { CONTACT_MAX_LENGTH, NOTE_MAX_LENGTH } from './constants'
import type { StorageRequest } from './types'
import { updateChurchVideos } from './updateChurchVideos'
import { videoKeys } from './videoKeys'

const refuse = (message: string) => new SyncError(400, 'invalid_request', message)

/** Who to answer and what they wrote, checked. */
export function parseStorageRequest(body: unknown): { contact: string; note: string } {
  const { contact, note } = (body ?? {}) as { contact?: unknown; note?: unknown }
  if (typeof contact !== 'string' || !contact.trim()) throw refuse('contact is required')
  if (contact.length > CONTACT_MAX_LENGTH) throw refuse('contact is too long')
  if (note !== undefined && typeof note !== 'string') throw refuse('note must be text')
  if (note && note.length > NOTE_MAX_LENGTH) throw refuse('note is too long')
  return { contact: contact.trim(), note: note?.trim() ?? '' }
}

/**
 * Keeps the church's request for storage, waiting for an admin (one per
 * church: asking again replaces it). `isNew`: none was waiting before.
 */
export async function requestStorage(
  store: SyncStore,
  church: ChurchState,
  userId: string | null,
  input: { contact: string; note: string }
): Promise<{ request: StorageRequest; isNew: boolean }> {
  const requestedBy = church.users.find(({ id }) => id === userId)?.name ?? null
  const request: StorageRequest = { ...input, requestedAt: Date.now(), requestedBy, doneAt: null }
  const { before } = await updateChurchVideos(store, church.id, (record) => ({
    ...record,
    storageRequest: request,
  }))
  await store.states.put(videoKeys.storageRequest(church.id), new TextEncoder().encode('{}'), {
    contentType: 'application/json',
    cacheControl: 'no-store',
  })
  return { request, isNew: !before.storageRequest || before.storageRequest.doneAt !== null }
}
