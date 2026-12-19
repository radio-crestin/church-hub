import { useLayoutEffect } from 'react'

import { rememberFrameLoading } from '../utils/rememberFrameLoading'

/**
 * Keeps a component's hash on the device while it loads, written before its
 * frame runs anything and dropped once it has drawn, failed or gone; if it
 * freezes the app, the hash stays, and next time it waits for a tap.
 */
export function useFrameLoadMemory(hash: string, loading: boolean): void {
  useLayoutEffect(() => {
    if (!loading) return
    rememberFrameLoading(hash, true)
    return () => rememberFrameLoading(hash, false)
  }, [hash, loading])
}
