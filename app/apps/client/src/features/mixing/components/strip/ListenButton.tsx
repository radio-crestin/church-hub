import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useListen } from '../../hooks/useListen'
import { useToggleListen } from '../../hooks/useToggleListen'

interface ListenButtonProps {
  /** The strip as the console names it ("ch/05"). */
  stripId: string
  /** The strip's name, for screen readers ("Listen to Lead Vox"). */
  stripName: string
  disabled?: boolean
}

/**
 * A strip's Listen: solos it alone on the console's phones, pressed (blue)
 * while it is the one being heard; pressed again, every solo goes back.
 */
export function ListenButton({
  stripId,
  stripName,
  disabled,
}: ListenButtonProps) {
  const { t } = useTranslation('mixing')
  const listening = useListen().data?.strip === stripId
  const toggle = useToggleListen()
  return (
    <button
      type="button"
      aria-pressed={listening}
      aria-label={t('strip.listenLabel', { name: stripName })}
      data-tooltip={t('strip.listenInfo')}
      disabled={disabled}
      onClick={() => toggle.mutate(listening ? null : stripId)}
      data-testid={`mixing-strip-${stripId}-listen`}
      className={`flex h-8 w-full items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
        listening
          ? 'bg-primary text-white'
          : 'bg-field text-fg-label enabled:hover:bg-hover enabled:hover:text-fg'
      }`}
    >
      <Headphones strokeWidth={1.75} className="h-3.5 w-3.5" />
      {t('strip.listen')}
    </button>
  )
}
