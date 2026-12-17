import { useSyncExternalStore } from 'react'

import {
  readLivestreamSocketState,
  subscribeLivestreamSocketState,
} from '../socket/livestreamSocketState'

/** The stream's status and start progress, as the app's socket heard them. */
export function useLivestreamSocketState() {
  return useSyncExternalStore(
    subscribeLivestreamSocketState,
    readLivestreamSocketState,
  )
}
