import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MUTE_LOOK } from './muteLook'

interface MuteButtonProps {
  muted: boolean
  /** The strip's name, for screen readers ("Mute Lead Vox"). */
  stripName: string
  disabled?: boolean
  onToggle: () => void
  testId?: string
}

/** A strip's mute: pressed (filled) while the strip is muted. Grey, as red means the projector. */
export function MuteButton({
  muted,
  stripName,
  disabled,
  onToggle,
  testId,
}: MuteButtonProps) {
  const { t } = useTranslation('mixing')
  const Icon = muted ? VolumeX : Volume2
  return (
    <button
      type="button"
      aria-pressed={muted}
      aria-label={t('strip.muteLabel', { name: stripName })}
      disabled={disabled}
      onClick={onToggle}
      data-testid={testId}
      className={`flex h-8 w-full items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
        muted
          ? MUTE_LOOK.muted
          : `${MUTE_LOOK.open} enabled:hover:bg-hover enabled:hover:text-fg`
      }`}
    >
      <Icon strokeWidth={1.75} className="h-3.5 w-3.5" />
      {t('strip.mute')}
    </button>
  )
}
