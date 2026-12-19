import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { useInfo } from '../../hooks/useInfoLine'
import type { MixParamInfo } from '../../types'

interface DeviceActivatorProps {
  info: MixParamInfo
  /** The device's name: "Gate". */
  name: string
  disabled?: boolean
  onWrite: ParamWrite
  testId: string
}

/** A device's on/off switch at the start of its title row: a filled dot when on, a ring when off. */
export function DeviceActivator({
  info,
  name,
  disabled,
  onWrite,
  testId,
}: DeviceActivatorProps) {
  const { t } = useTranslation('mixing')
  const isOn = info.value === true
  const label = t('detail.activator', { name })
  const infoProps = useInfo(
    t('detail.switchInfo', {
      info: label,
      state: isOn ? t('detail.on') : t('detail.off'),
    }),
  )
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      disabled={disabled || info.readonly}
      onClick={() => onWrite(info, !isOn)}
      data-testid={testId}
      {...infoProps}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
    >
      <span
        aria-hidden="true"
        className={`h-3 w-3 rounded-full ${
          isOn ? 'bg-fg' : 'shadow-[inset_0_0_0_1.5px_var(--color-fg-hint)]'
        }`}
      />
    </button>
  )
}
