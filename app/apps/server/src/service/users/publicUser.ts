import type { Permission } from './types'

/*
 * The account every desktop app starts with (db/migrations/seed-public-user):
 * songs and the Bible, read only, for the congregation's phones and links.
 */

/**
 * Its sync uuid, the same on every install ("public" in hex), so a church's
 * devices share one Public account instead of each adding its own.
 */
export const PUBLIC_USER_UUID = '7075626c696300000000000000000001'

export const PUBLIC_USER_NAME = 'Public'

export const PUBLIC_USER_PERMISSIONS: readonly Permission[] = [
  'songs.view',
  'bible.view',
]
