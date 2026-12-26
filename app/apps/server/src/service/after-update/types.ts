/** What the app may tell people on the first start after an update. */
export const AFTER_UPDATE_NOTICES = ['whats-new', 'cloud-backup'] as const

export type AfterUpdateNotice = (typeof AFTER_UPDATE_NOTICES)[number]

/**
 * The last update of this computer's Church Hub, kept until the next one:
 * the notices about it that were closed don't come back before then.
 */
export interface AfterUpdate {
  /** Null for a version from before it was remembered. */
  fromVersion: string | null
  toVersion: string
  closed: AfterUpdateNotice[]
}
