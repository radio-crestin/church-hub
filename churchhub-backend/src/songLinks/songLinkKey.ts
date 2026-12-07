/** Where a shared song is kept, in the service's private bucket. */
export function songLinkKey(linkId: string): string {
  return `song-links/${linkId}.json`
}

/** Which link a church's song has now, by its legacySongLinkId. */
export function songLinkOfSongKey(legacyId: string): string {
  return `song-links/of-song/${legacyId}.json`
}
