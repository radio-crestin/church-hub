import { useTranslation } from 'react-i18next'

interface SpillButtonProps {
  dca: number
  /** The DCA's name, for screen readers ("Show only the channels in Band"). */
  name: string
  /** Its channels are shown alone now. */
  pressed: boolean
  onSpill: (dca: number) => void
}

/** X AIR Edit's DCA Spill, on the DCA's own strip: the desk shows only its channels; pressed again, the desk as it was. */
export function SpillButton({ dca, name, pressed, onSpill }: SpillButtonProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={t('mixer.spill.button', { name })}
      data-tooltip={t('mixer.spill.button', { name })}
      onClick={() => onSpill(dca)}
      data-testid={`mixing-dca-spill-${dca}`}
      className={`h-7 w-full truncate rounded-md text-[11px] font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        pressed
          ? 'bg-fg text-app'
          : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      {t('mixer.spill.short')}
    </button>
  )
}
