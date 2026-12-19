import type { RestoreOwner } from '../../routing/types'

/** A capture at a tap point as the owner of the routing it sets for its seconds: one at a time, so no id. */
export const LISTENING_OWNER: RestoreOwner = { kind: 'listening', id: '' }
