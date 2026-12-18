import { mixingRequest } from './mixingRequest'
import type { MixDiffEntry, MixScene, RestoreResult, SceneKind } from '../types'

/** Snapshots and console backups, newest first. */
export function fetchMixScenes(filter: {
  kind?: SceneKind
  consoleId?: string
}): Promise<MixScene[]> {
  const query = new URLSearchParams()
  if (filter.kind) query.set('kind', filter.kind)
  if (filter.consoleId) query.set('consoleId', filter.consoleId)
  return mixingRequest<MixScene[]>(`scenes?${query}`)
}

/** Keeps what the console holds now; `capture` from the Changes view's Capture. */
export function takeMixScene(input: {
  kind: SceneKind
  name?: string
  capture?: boolean
}): Promise<MixScene> {
  return mixingRequest<MixScene>('scenes', input)
}

export function renameMixScene(id: number, name: string): Promise<MixScene> {
  return mixingRequest<MixScene>(`scenes/${id}`, { name }, 'PUT')
}

export function deleteMixScene(id: number): Promise<{ deleted: number }> {
  return mixingRequest(`scenes/${id}`, undefined, 'DELETE')
}

/** What differs from scene `id` to `against`: now, or another scene (A/B). */
export function diffMixScene(
  id: number,
  against: number | 'now',
): Promise<MixDiffEntry[]> {
  return mixingRequest<MixDiffEntry[]>(`scenes/${id}/diff?against=${against}`)
}

/** Writes what differs from now as one change you can undo: the sound, and the setup too with `withSetup`. */
export function restoreMixScene(
  id: number,
  withSetup = false,
): Promise<RestoreResult> {
  return mixingRequest<RestoreResult>(`scenes/${id}/restore`, { withSetup })
}

/** A delete's Undo: the same scene back, as it was. */
export function undeleteMixScene(id: number): Promise<MixScene> {
  return mixingRequest<MixScene>(`scenes/${id}/undelete`, {})
}

/** Keeps a .scn file as a snapshot or backup (nothing is written to the console). */
export function importMixScene(input: {
  text: string
  fileName: string
  kind: SceneKind
  consoleId?: string | null
}): Promise<MixScene> {
  return mixingRequest<MixScene>('scenes/import', input)
}

/** The scene's .scn file, for a download link. */
export function mixSceneFileUrl(id: number): string {
  return `/api/mixing/scenes/${id}/file`
}
