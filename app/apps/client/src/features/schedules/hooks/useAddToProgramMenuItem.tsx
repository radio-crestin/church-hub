import { CalendarPlus, ListChecks } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import type { ContextMenuItem } from '~/ui/menu'
import { useToast } from '~/ui/toast'
import { useAddItemToSchedule } from './useAddItemToSchedule'
import { useSchedules } from './useSchedules'
import { useSelectedScheduleId } from './useSelectedScheduleId'
import type { AddToScheduleInput } from '../types'

interface AddToProgramTarget {
  input: AddToScheduleInput
  /** The toast once it is in, e.g. "„Title” a fost adăugată în prezentare". */
  addedMessage: string
  /** Opens the full picker (several programs, a new one); its row is last. */
  onChooseMore?: () => void
}

/**
 * The "Add to presentation" row of a right-click menu, with the presentations
 * as its submenu: the one the Presentations panel has open first, then the
 * most recently changed. Null without permission to edit presentations.
 */
export function useAddToProgramMenuItem() {
  const { t } = useTranslation('schedules')
  const { hasPermission } = usePermissions()
  const { showToast } = useToast()
  const { data: schedules = [] } = useSchedules()
  const selectedScheduleId = useSelectedScheduleId()
  const { mutate: addItem } = useAddItemToSchedule()
  const canEdit = hasPermission('programs.edit')

  const orderedSchedules = useMemo(
    () =>
      [...schedules].sort((a, b) => {
        if (a.id === selectedScheduleId) return -1
        if (b.id === selectedScheduleId) return 1
        return b.updatedAt - a.updatedAt
      }),
    [schedules, selectedScheduleId],
  )

  return useCallback(
    ({
      input,
      addedMessage,
      onChooseMore,
    }: AddToProgramTarget): ContextMenuItem | null => {
      if (!canEdit) return null

      const programRows: ContextMenuItem[] = orderedSchedules.map(
        (schedule) => ({
          id: `program-${schedule.id}`,
          label: schedule.title,
          onSelect: () =>
            addItem(
              { scheduleId: schedule.id, input },
              {
                onSuccess: () => showToast(addedMessage, 'success'),
                onError: () => showToast(t('messages.error'), 'error'),
              },
            ),
          testId: 'add-to-program-option',
        }),
      )
      const emptyRow: ContextMenuItem = {
        id: 'no-programs',
        label: t('panel.noSchedules'),
        disabled: true,
      }
      const chooseRow: ContextMenuItem[] = onChooseMore
        ? [
            {
              id: 'choose-programs',
              label: t('contextMenu.choosePrograms'),
              icon: <ListChecks strokeWidth={1.5} />,
              onSelect: onChooseMore,
              separatorBefore: true,
              testId: 'add-to-program-choose',
            },
          ]
        : []

      return {
        id: 'add-to-program',
        label: t('contextMenu.addToProgram'),
        icon: <CalendarPlus strokeWidth={1.5} />,
        submenu: [
          ...(programRows.length > 0 ? programRows : [emptyRow]),
          ...chooseRow,
        ],
        testId: 'add-to-program',
      }
    },
    [canEdit, orderedSchedules, addItem, showToast, t],
  )
}
