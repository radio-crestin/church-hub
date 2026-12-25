import { join } from 'node:path'

import { userCacheDir } from '../../../../scripts/worktree-common'

/** Everything these videos keep, in this user's cache, shared by every checkout. */
export const whatsNewCacheDir = () => join(userCacheDir(), 'whats-new')

/** Where a version's videos wait for its release: made, then uploaded. */
export const videosDir = (version: string) => join(whatsNewCacheDir(), version)
