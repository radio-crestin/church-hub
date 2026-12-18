import type { RestoreOwner } from '../../routing/types'

/** The playback as the owner of the channels it switches to USB: one at a time, so no id. */
export const PLAYBACK_OWNER: RestoreOwner = { kind: 'playback', id: '' }
