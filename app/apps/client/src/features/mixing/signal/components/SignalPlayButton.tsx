import { Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SignalPlayButtonProps {
  playing: boolean
  disabled?: boolean
  onClick: () => void
}

/** The page's one big control: blue, the primary action; no rings, no pulse. */
export function SignalPlayButton({
  playing,
  disabled,
  onClick,
}: SignalPlayButtonProps) {
  const { t } = useTranslation('mixing')
  const Icon = playing ? Square : Play
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={playing}
      aria-label={playing ? t('signal.stop') : t('signal.play')}
      data-testid="signal-play"
      className="flex size-32 items-center justify-center rounded-full bg-primary text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-4 focus-visible:ring-offset-app active:scale-[0.97] disabled:opacity-50"
    >
      <Icon
        aria-hidden="true"
        className="size-12"
        strokeWidth={1.5}
        fill="currentColor"
      />
    </button>
  )
}
