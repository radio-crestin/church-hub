import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { paramTestId } from './paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'
import { deviceParamLabel } from '../../utils/deviceParamLabel'
import { mixTargetKey } from '../../utils/mixValueKey'
import { paramInfoText } from '../../utils/paramInfoText'

interface ParamBitsProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
  label?: string
  /** Each bit's name on its chip; its number (1, 2, …) when omitted. */
  bitLabel?: (bit: number) => string
}

/** A set of on/off members as one number (a strip's DCAs, its mute groups): a chip per member, grey fill when in. */
export function ParamBits({
  info,
  disabled,
  onWrite,
  label,
  bitLabel = (bit) => String(bit + 1),
}: ParamBitsProps) {
  const { t } = useTranslation('mixing')
  const name = label ?? deviceParamLabel(info.param, t)
  const bits = info.type.kind === 'bitmap' ? info.type.bits : 0
  const value = typeof info.value === 'number' ? info.value : 0
  const members = Array.from({ length: bits }, (_, bit) => bit)
  const infoProps = useInfo(
    t('controls.info', {
      info: paramInfoText(info, name, t),
      value: members
        .filter((bit) => value & (1 << bit))
        .map(bitLabel)
        .join(', '),
      hint: t('detail.setup.bitsHint'),
    }),
  )
  const testId = paramTestId(info, mixTargetKey(info.target))
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-xs text-fg-label">{name}</span>
      <div
        role="group"
        aria-label={name}
        className="flex flex-wrap gap-1"
        {...infoProps}
      >
        {members.map((bit) => {
          const isIn = (value & (1 << bit)) !== 0
          return (
            <button
              key={bit}
              type="button"
              aria-pressed={isIn}
              aria-label={t('detail.setup.member', {
                group: name,
                member: bitLabel(bit),
              })}
              disabled={disabled || info.readonly}
              onClick={() => onWrite(info, value ^ (1 << bit))}
              data-testid={`${testId}-${bit + 1}`}
              className={`h-8 min-w-8 whitespace-nowrap rounded-lg px-2 text-xs font-medium tabular-nums transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 ${
                isIn
                  ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
                  : 'bg-field text-fg-hint hover:bg-hover hover:text-fg-label'
              }`}
            >
              {bitLabel(bit)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
