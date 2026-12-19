import { Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Select } from '~/ui/select'
import { SLIDE_LABELS } from '../../utils/slideLabels'

interface SlideLabelSelectProps {
  label: string | null | undefined
  onChange: (label: string | null) => void
  disabled?: boolean
}

/** The slide's label (V1, C1, Bridge, …), or none. */
export function SlideLabelSelect({
  label,
  onChange,
  disabled,
}: SlideLabelSelectProps) {
  const { t } = useTranslation('songs')
  const current = label ?? ''
  // A label typed as text (or imported) that is not one of the presets.
  const options =
    current && !SLIDE_LABELS.includes(current)
      ? [current, ...SLIDE_LABELS]
      : SLIDE_LABELS

  return (
    <div className="inline-flex items-center gap-1.5">
      <Tag size={13} className="text-fg-hint" aria-hidden="true" />
      <Select
        size="sm"
        className="w-32"
        value={current}
        disabled={disabled}
        onChange={(picked) => onChange(picked || null)}
        testId="slide-label-select"
        aria-label={t('chords.setLabel')}
        options={[
          { value: '', label: t('songEditor.noLabel') },
          ...options.map((option) => ({ value: option, label: option })),
        ]}
      />
    </div>
  )
}
