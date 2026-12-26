import { fetcher } from '~/utils/fetcher'

/** Which device a version was made on (when known), and when (seconds). */
export interface VersionOrigin {
  device: string | null
  savedAt: number
}

/**
 * A version kept with a song or program whose same part was changed on two
 * devices before they synced; `shown`: where the one on screen comes from.
 */
export interface OtherVersion extends VersionOrigin {
  id: string
  shown: VersionOrigin
}

/** What keeps other versions, as the API names it. */
export type VersionedKind = 'songs' | 'schedules'

/** Shows the kept version, or lets it go (`keep` the one on screen). */
export async function chooseVersion(
  kind: VersionedKind,
  id: number,
  versionId: string,
  choice: 'show' | 'keep',
): Promise<void> {
  const response = await fetcher<{ error?: string }>(
    `/api/${kind}/${id}/other-versions/${versionId}`,
    { method: choice === 'show' ? 'POST' : 'DELETE' },
  )
  if (response.error) throw new Error(response.error)
}
