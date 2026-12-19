import { useCallback, useRef } from 'react'

import { useBroadcastAction } from './useBroadcastAction'
import { newGestureId } from '../../utils/newGestureId'

type Gesture = { id: string; end: boolean }

/**
 * Writes one control of the broadcast mix with `tool`: a drag's moves share a gesture (one change in the log,
 * rewritten as it moves, `end` when it is let go); a click or a typed value is a change of its own.
 */
export function useBroadcastWrite<I extends object>(tool: string) {
  const action = useBroadcastAction<I & { gesture?: Gesture }>(tool)
  const drags = useRef(new Map<string, string>())
  const { run } = action
  return useCallback(
    (key: string, input: I, end?: boolean) => {
      if (end === undefined) return run(input)
      const id = drags.current.get(key) ?? newGestureId()
      if (end) drags.current.delete(key)
      else drags.current.set(key, id)
      run({ ...input, gesture: { id, end } })
    },
    [run],
  )
}
