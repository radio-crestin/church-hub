import { useEffect, useEffectEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useAddItemResults } from '../hooks/useAddItemResults'
import type { LateAdd } from '../hooks/useLateAdds'
import type { AddItemWindows } from '../types'
import { canTakeUnseen, isBeingTried, resultAt } from '../utils/resultState'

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
  const isFound = isSettled && !isBeingTried(result)

  const settle = useEffectEvent(() => {
    const input =
      result && 'adds' in result && canTakeUnseen(result) ? result.adds : null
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

  return null
}
