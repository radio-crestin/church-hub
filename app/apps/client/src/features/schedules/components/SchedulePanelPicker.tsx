import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Select, type SelectOption } from '~/ui/select'
import { useToast } from '~/ui/toast'
import { Tooltip } from '~/ui/tooltip/Tooltip'
import { useUpsertSchedule } from '../hooks'

interface SchedulePanelPickerProps {
  options: SelectOption<number>[]
  value: number | null
  onChange: (scheduleId: number | null) => void
  /** Opens the "new program" dialog; absent without permission to create. */
  onNewProgram?: () => void
}

/**
 * Picks the program the panel shows. "+" beside it makes a new program, and
 * a name that is not in the list can be made into one right from the search.
 */
export function SchedulePanelPicker({
  options,
  value,
  onChange,
  onNewProgram,
}: SchedulePanelPickerProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const upsertSchedule = useUpsertSchedule()

  async function createNamed(title: string) {
    const result = await upsertSchedule.mutateAsync({ title })
    if (!result.success || !result.data) {
      showToast(t('messages.error'), 'error')
      return null
    }
    showToast(t('messages.saved'), 'success')
    return result.data.id
  }

  return (
    <div className="flex items-center gap-2">
      <Select
        options={options}
        value={value}
        onChange={onChange}
        onCreate={onNewProgram ? createNamed : undefined}
        createLabel={t('panel.createNamed')}
        placeholder={t('panel.selectSchedule')}
        className="min-w-0 flex-1"
        testId="schedule-picker"
      />
      {onNewProgram && (
        <Tooltip content={t('panel.newSchedule')} position="bottom">
          <button
            type="button"
            onClick={onNewProgram}
            data-testid="schedule-picker-new"
            aria-label={t('panel.newSchedule')}
            className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </Tooltip>
      )}
    </div>
  )
}
