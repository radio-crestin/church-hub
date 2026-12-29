import { type KeyboardEvent, useEffect, useEffectEvent, useState } from 'react'

import type { AddItemGroup, AddItemResult } from '../types'

interface PickedResultOptions {
  groups: AddItemGroup[]
  /** The first result is for what is typed now. */
  isSettled: boolean
  /** Enter was pressed on it. */
  onChoose: (result: AddItemResult) => void
}

/** A web address with something wrong is only added by an Enter pressed after it is said. */
const hasProblem = (result: AddItemResult) =>
  'problem' in result && !!result.problem && result.problem !== 'no_app'

const isTrying = (result: AddItemResult | undefined) =>
  !!result && 'isTrying' in result && !!result.isTrying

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
  const inList = (index: number) =>
    ((index % results.length) + results.length) % results.length
  const chosen = results.find(({ key }) => key === pickedKey)
  const picked = chosen ?? results[inList(stepsAhead)]
  const isReady = (isSettled || !!chosen) && !isTrying(picked)

  const takeWaitingEnter = useEffectEvent(() => {
    setIsEnterWaiting(false)
    if (picked && !hasProblem(picked)) onChoose(picked)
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
      // The press that opened the window may still be held.
      if (event.repeat) return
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
    if (results.length === 0) return
    const at = results.findIndex(({ key }) => key === picked?.key)
    pick(results[inList(at + step)].key)
  }

  return { picked, pick, onKeyDown, isEnterWaiting }
}
