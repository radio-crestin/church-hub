import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { DbInput } from './DbInput'
import type { MixState, MixValue } from '../../types'
import { targetLabel } from '../../utils/targetLabel'

interface MixValueRowProps {
  value: MixValue
  mix: MixState | undefined
  disabled: boolean
  onChange: (value: MixValue) => void
  onRemove: () => void
}

/** One setting of a mix: which strip, and its fader in dB or On / Muted. */
export function MixValueRow({
  value,
  mix,
  disabled,
  onChange,
  onRemove,
}: MixValueRowProps) {
  const { t } = useTranslation('mixing')
  const name = targetLabel(value.target, mix, t)
  const option = (on: boolean) => (
    <button
      type="button"
      aria-pressed={value.value === on}
      disabled={disabled}
      onClick={() => onChange({ ...value, param: 'on', value: on })}
      className={`h-8 min-w-16 rounded-md px-2 text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed ${
        value.value === on
          ? 'bg-selected text-fg'
          : 'text-fg-label enabled:hover:text-fg'
      }`}
    >
      {t(on ? 'changes.on' : 'changes.muted')}
    </button>
  )

  return (
    <li
      data-testid="mixing-layer-value"
      className="flex min-h-11 items-center gap-3 border-b border-line last:border-b-0"
    >
      <p className="min-w-0 flex-1 truncate text-sm text-fg">
        {name}
        <span className="text-fg-hint">
          {' '}
          · {t(`changes.param.${value.param}`)}
        </span>
      </p>
      {value.param === 'on' ? (
        <div className="flex rounded-lg bg-field p-0.5">
          {option(true)}
          {option(false)}
        </div>
      ) : (
        <DbInput
          value={value.value}
          label={t('mixes.levelLabel', { name })}
          disabled={disabled}
          onChange={(db) => onChange({ ...value, param: 'level', value: db })}
        />
      )}
      {!disabled && (
        <HeaderIconButton
          label={t('mixes.removeSetting', { name })}
          onClick={onRemove}
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      )}
    </li>
  )
}
