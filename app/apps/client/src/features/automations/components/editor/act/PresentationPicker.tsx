import { useTranslation } from 'react-i18next'

import { useSchedules } from '~/features/schedules/hooks'
import { Select } from '~/ui/select'
import type { NamedId } from '../../../draft/types'

interface PresentationPickerProps {
  chosen: NamedId | null
  onChange: (presentation: NamedId) => void
}

/** Which of the church's presentations starts or stops. */
export function PresentationPicker({
  chosen,
  onChange,
}: PresentationPickerProps) {
  const { t } = useTranslation('automations')
  const { data: schedules = [] } = useSchedules()
  return (
    <div className="flex max-w-md flex-col gap-2">
      <p id="automation-presentation" className="text-sm text-fg-label">
        {t('editor.do.whichPresentation')}
      </p>
      <Select
        aria-labelledby="automation-presentation"
        value={chosen?.id ?? null}
        placeholder={t('editor.do.choosePresentation')}
        options={schedules.map(({ id, title }) => ({
          value: id,
          label: title,
        }))}
        onChange={(id) =>
          onChange({
            id,
            title: schedules.find((one) => one.id === id)?.title ?? null,
          })
        }
        testId="automation-presentation"
      />
    </div>
  )
}
