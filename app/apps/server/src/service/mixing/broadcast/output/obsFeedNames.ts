/** The OBS Media Sources Church Hub makes for the broadcast mix: the mix, and the backup a port above it. */
export const OBS_FEEDS = [
  { id: 'mix', name: 'Church Hub · Broadcast mix', offset: 0 },
  { id: 'backup', name: 'Church Hub · Backup', offset: 1 },
] as const

export const OBS_FEED_NAMES: ReadonlySet<string> = new Set(
  OBS_FEEDS.map((feed) => feed.name),
)
