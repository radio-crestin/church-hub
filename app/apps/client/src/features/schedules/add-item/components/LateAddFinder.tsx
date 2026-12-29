import { useEffect, useEffectEvent } from 'react'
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
  onSettled: (id: number, found: LateAdd['found'] | null) => void
}

/** Goes on looking for what was asked for, after its window was left. */
export function LateAddFinder({
  late,
  scheduleId,
  windows,
  onSettled,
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

  const settle = useEffectEvent(() => {
    if (!result || !input) {
      showToast(t('messages.notAdded', { name: late.typed }), 'error')
      onSettled(late.id, null)
      return
    }
    onSettled(late.id, { input, name: result.title })
  })
  useEffect(() => {
    if (isFound) settle()
  }, [isFound])
  useEffect(() => {
    const givenUp = setTimeout(() => settle(), FOUND_WITHIN_MS)
    return () => clearTimeout(givenUp)
  }, [])

  return null
}
