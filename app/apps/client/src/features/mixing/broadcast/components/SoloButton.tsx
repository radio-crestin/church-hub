import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SoloButtonProps {
  soloed: boolean
  name: string
  disabled?: boolean
  onToggle: () => void
  testId: string
}

/** A strip's solo: what the operator's headphones hear, never the stream. Pressed (filled) while soloed. */
export function SoloButton({
  soloed,
  name,
  disabled,
  onToggle,
  testId,
}: SoloButtonProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-pressed={soloed}
      aria-label={t('broadcast.strip.soloLabel', { name })}
      disabled={disabled}
      onClick={onToggle}
      data-testid={testId}
      className={`flex h-8 w-full items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
        soloed
          ? 'bg-fg text-app'
          : 'bg-field text-fg-label enabled:hover:bg-hover enabled:hover:text-fg'
      }`}
    >
      <Headphones strokeWidth={1.75} className="h-3.5 w-3.5" />
      {t('broadcast.strip.solo')}
    </button>
  )
}
