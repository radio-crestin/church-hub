import { useMemo, useSyncExternalStore } from 'react'

import { onOwnWrites, ownWrites } from './ownWrites'
import { unreadOwnWrites } from './unreadOwnWrites'
import type { ChangePage } from '../types'

/** unreadOwnWrites, kept up to date. */
export function useUnreadOwnWrites(shown: ChangePage | undefined) {
  const writes = useSyncExternalStore(onOwnWrites, ownWrites)
  return useMemo(() => unreadOwnWrites(writes, shown), [writes, shown])
}
