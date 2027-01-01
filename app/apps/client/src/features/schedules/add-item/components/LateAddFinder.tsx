import { useEffect, useEffectEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useAddItemResults } from '../hooks/useAddItemResults'
import type { LateAdd } from '../hooks/useLateAdds'
import type { AddItemWindows } from '../types'
import { canTakeUnseen, isBeingTried, resultAt } from '../utils/resultState'

/** Past this it is said not to be added: what comes after it waits for it. */
const FOUND_WITHIN_MS = 30_000

interface LateAddFinderProps {
  late: LateAdd
  scheduleId: number
  windows: AddItemWindows
}

/** Goes on looking for what was asked for, after its window was left. */
export function LateAddFinder({
  late,
  scheduleId,
  windows,
}: LateAddFinderProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { groups, isSettled } = useAddItemResults(
    late.typed,
    scheduleId,
    windows,
    () => {},
  )
  const result = resultAt(groups, late.steps)
  const input =
    result && 'adds' in result && canTakeUnseen(result) ? result.adds : null
  // An address that is taken needn't load: the page has its name once opened.
  const isFound = isSettled && (!!input || !isBeingTried(result))
  const isOver = useRef(false)

  /** Never without a word: what isn't found, or no longer looked for, is said. */
  const settle = useEffectEvent((found: typeof input) => {
    if (isOver.current) return
    isOver.current = true
    if (!found)
      showToast(t('messages.notAdded', { name: late.typed.trim() }), 'error')
    late.settle(
      found && { input: found, name: result?.title ?? late.typed.trim() },
    )
  })
  useEffect(() => {
    if (isFound) settle(input)
  }, [isFound, input])

  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    clearTimeout(leaving.current)
    const givenUp = setTimeout(() => settle(null), FOUND_WITHIN_MS)
    return () => {
      clearTimeout(givenUp)
      // Its page is left for another; not when React only runs effects twice.
      leaving.current = setTimeout(() => settle(null))
    }
  }, [])

  return null
}
