import { AudioLines, Cable } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePlayingMixerId } from '~/features/mixing/mixers/virtual/hooks/usePlayingMixerId'
import { useVirtualMixerName } from '~/features/mixing/mixers/virtual/hooks/useVirtualMixerName'
import { RadioCard } from '~/ui/radio-card'
import type { ObsSound, ObsSoundSource } from '../../../hooks/useObsSound'

const CHOICES = [
  { source: 'church-hub', icon: AudioLines },
  { source: 'mixer', icon: Cable },
] as const

interface ObsSoundChoicesProps {
  sound: ObsSound
  switchingTo: ObsSoundSource | null
  disabled: boolean
  onChoose: (source: ObsSoundSource) => void
}

/** Where OBS can get its sound; none is chosen while it plays its own. An empty virtual mixer can't be. */
export function ObsSoundChoices({
  sound: { source, problem },
  switchingTo,
  disabled,
  onChoose,
}: ObsSoundChoicesProps) {
  const { t } = useTranslation('livestream')
  // With several virtual mixers, the choice says which one.
  const mixerName = useVirtualMixerName(usePlayingMixerId())
  return (
    <div
      role="radiogroup"
      aria-label={t('obsSettings.sound.title')}
      className="grid gap-2 sm:grid-cols-2"
    >
      {CHOICES.map(({ source: choice, icon }) => (
        <RadioCard
          key={choice}
          icon={icon}
          title={
            (choice === 'church-hub' && mixerName) ||
            t(`obsSettings.sound.${choice}.title`)
          }
          caption={t(`obsSettings.sound.${choice}.caption`)}
          selected={source === choice}
          busy={switchingTo === choice}
          disabled={
            disabled ||
            (choice === 'church-hub' && problem?.key === 'obsSound.emptyMix')
          }
          onSelect={() => onChoose(choice)}
          testId={`obs-sound-${choice}`}
        />
      ))}
    </div>
  )
}
