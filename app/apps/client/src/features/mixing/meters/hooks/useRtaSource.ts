import { useSyncExternalStore } from 'react'

import { onRtaFrame, readRta } from '../service/meterStore'

const subscribe = (listener: () => void) => onRtaFrame(listener)

/**
 * What the analyser measures now: a strip path, null when the console picks
 * it (an X32), undefined before the first frame. Renders only when it changes.
 */
export function useRtaSource(): string | null | undefined {
  return useSyncExternalStore(subscribe, () => readRta()?.source)
}
