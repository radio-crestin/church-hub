import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'

interface EffectBypassProps {
  /** The effect's name: "Plate". */
  name: string
  bypass: boolean
  disabled: boolean
  onToggle: () => void
  testId: string
}

/** An effect's on/off dot at the start of its title row: filled while it plays, a ring while bypassed. */
export function EffectBypass({
  name,
  bypass,
  disabled,
  onToggle,
  testId,
}: EffectBypassProps) {
  const { t } = useTranslation('mixing')
  const infoProps = useInfo(
    t(bypass ? 'hostFx.effect.bypassedInfo' : 'hostFx.effect.onInfo', { name }),
  )
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!bypass}
      aria-label={t('hostFx.effect.on', { name })}
      disabled={disabled}
      onClick={onToggle}
      data-testid={testId}
      data-bypass={bypass}
      {...infoProps}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
    >
      <span
        aria-hidden="true"
        className={`h-3 w-3 rounded-full ${
          bypass
            ? 'shadow-[inset_0_0_0_1.5px_var(--color-fg-hint)]'
            : 'bg-primary'
        }`}
      />
    </button>
  )
}
