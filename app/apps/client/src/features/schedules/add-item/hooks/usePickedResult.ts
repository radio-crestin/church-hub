import { type KeyboardEvent, useEffect, useEffectEvent, useState } from 'react'

import type { AddItemGroup, AddItemResult } from '../types'
import { canTakeUnseen, isBeingTried, resultAt } from '../utils/resultState'

interface PickedResultOptions {
  groups: AddItemGroup[]
  /** The first result is for what is typed now. */
  isSettled: boolean
  /** Enter was pressed on it. */
  onChoose: (result: AddItemResult) => void
}

/**
 * The result chosen in the add window: the first, until the arrows or a click
 * choose another. Enter takes it. Pressed before the results caught up with
 * the typing, both wait for them, so none is taken for fewer letters.
 */
export function usePickedResult({
  groups,
  isSettled,
  onChoose,
}: PickedResultOptions) {
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  /** How far the arrows went while the results were still looked for. */
  const [stepsAhead, setStepsAhead] = useState(0)
  const [isEnterWaiting, setIsEnterWaiting] = useState(false)
  const results = groups.flatMap((group) => group.results)
  const chosen = results.find(({ key }) => key === pickedKey)
  const picked = chosen ?? resultAt(groups, stepsAhead)
  const isReady = (isSettled || !!chosen) && !isBeingTried(picked)

  const takeWaitingEnter = useEffectEvent(() => {
    setIsEnterWaiting(false)
    if (picked && canTakeUnseen(picked)) onChoose(picked)
  })
  useEffect(() => {
    if (isEnterWaiting && isReady) takeWaitingEnter()
  }, [isEnterWaiting, isReady])

  const pick = (key: string | null) => {
    setPickedKey(key)
    setStepsAhead(0)
    setIsEnterWaiting(false)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!isReady) setIsEnterWaiting(true)
      else if (picked) onChoose(picked)
      return
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    // Counted from the first of the results to come, not of those before.
    if (!isSettled && !chosen) {
      setStepsAhead(stepsAhead + step)
      setIsEnterWaiting(false)
      return
    }
    const at = results.findIndex(({ key }) => key === picked?.key)
    pick(resultAt(groups, at + step)?.key ?? null)
  }

  return {
    picked,
    /** It is what Enter takes now, not only what the last letters found. */
    isPickCurrent: isSettled || !!chosen,
    pick,
    onKeyDown,
    isEnterWaiting,
    stepsAhead,
  }
}
