/** The OBS Media Source Church Hub makes for the broadcast mix. */
export const OBS_FEED = 'Church Hub · Broadcast mix'

/** The second source it made up to v0.1.118: the backup is inside the one feed now, so this one is taken out. */
export const OLD_BACKUP_FEED = 'Church Hub · Backup'

export const OBS_FEED_NAMES: ReadonlySet<string> = new Set([
  OBS_FEED,
  OLD_BACKUP_FEED,
])
