import { useTranslation } from 'react-i18next'

import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import type { MixParamInfo } from '../../types'
import { SOURCE_COUNTS } from '../../utils/sourceCounts'
import { sourceNumberLabel } from '../../utils/sourceNumberLabel'

interface SourcePickerProps {
  /** Which kind of source (`config/srcgrp`), and which one of it (`config/srcin`). */
  group: MixParamInfo
  number: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  label: string
}

/** A source picked in two steps, as a WING names it: which kind ("Local inputs"), then which one ("Input 3"). */
export function SourcePicker({
  group,
  number,
  disabled,
  onWrite,
  label,
}: SourcePickerProps) {
  const { t } = useTranslation('mixing')
  const from = typeof group.value === 'string' ? group.value : 'OFF'
  const count = SOURCE_COUNTS[from] ?? 0
  const now = Number(number.value)
  const numbers = Array.from({ length: Math.max(count, now || 0) }, (_, i) =>
    String(i + 1),
  )
  return (
    <div className="grid min-w-0 grid-cols-2 items-end gap-2">
      <ParamSelect
        info={group}
        disabled={disabled}
        onWrite={onWrite}
        label={label}
      />
      {count > 0 && (
        <ParamSelect
          info={{
            ...number,
            type: { kind: 'enum', values: numbers },
            value: String(now),
          }}
          disabled={disabled}
          onWrite={(_, value, end) => onWrite(number, Number(value), end)}
          label={t('detail.setup.which')}
          choiceName={(value) => sourceNumberLabel(from, Number(value), t)}
        />
      )}
    </div>
  )
}
