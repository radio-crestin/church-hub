import { RefreshCw } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { InputRow } from './InputRow'
import { useMeterWatch } from '../../../meters/hooks/useMeterWatch'
import { mixingErrorKey } from '../../../utils/mixingErrorKey'
import type { useMixerInputs } from '../hooks/useMixerInputs'
import type { InputSelection } from '../types'
import { inputKey } from '../utils/inputKey'

const INPUTS = ['inputs'] as const

interface InputPickerProps {
  found: ReturnType<typeof useMixerInputs>
  selection: InputSelection
  onChange: (selection: InputSelection) => void
  /** The inputs the mixer has already. */
  taken?: InputSelection
}

/**
 * Which sounds go into a virtual mixer: the console over USB and each sound input of this computer, with its level
 * moving as someone speaks or plays, so an input is known by its sound. The inputs are listened to only while this shows.
 */
export function InputPicker({
  found,
  selection,
  onChange,
  taken = {},
}: InputPickerProps) {
  const { t } = useTranslation('mixing')
  const questionId = useId()
  const { inputs, error, isLooking, lookAgain } = found
  useMeterWatch(INPUTS, null, inputs !== undefined && inputs.length > 0)
  return (
    <fieldset className="min-w-0" aria-labelledby={questionId}>
      <div className="mb-1.5 flex min-h-8 flex-wrap items-center gap-x-3">
        <p id={questionId} className="flex-1 basis-48 text-sm text-fg-label">
          {t('virtual.inputs.question')}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isLooking}
          onClick={lookAgain}
          data-testid="virtual-inputs-look-again"
        >
          <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('virtual.inputs.lookAgain')}
        </Button>
      </div>
      {error && !inputs ? (
        <p className="text-sm text-danger">{t(mixingErrorKey(error))}</p>
      ) : inputs?.length === 0 ? (
        <p
          className="rounded-lg border border-line px-3 py-4 text-sm text-fg-hint"
          data-testid="virtual-inputs-none"
        >
          {t('virtual.inputs.none')}
        </p>
      ) : inputs ? (
        <ul className="rounded-lg border border-line">
          {inputs.map((input) => {
            const key = inputKey(input)
            return (
              <InputRow
                key={key}
                input={input}
                chosen={selection[key] ?? []}
                taken={taken[key] ?? []}
                onChange={(chosen) => onChange({ ...selection, [key]: chosen })}
              />
            )
          })}
        </ul>
      ) : (
        <p className="px-3 py-4 text-sm text-fg-hint">
          {t('virtual.inputs.looking')}
        </p>
      )}
    </fieldset>
  )
}
