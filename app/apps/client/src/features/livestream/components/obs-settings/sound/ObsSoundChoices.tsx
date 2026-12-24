import { AudioLines, Cable, SlidersVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { RadioCard } from '~/ui/radio-card'
import type { ObsSound, ObsSoundSource } from '../../../hooks/useObsSound'

const ICONS = {
  'church-hub': AudioLines,
  mixer: Cable,
  'ai-mixing': SlidersVertical,
}

interface ObsSoundChoicesProps {
  sound: ObsSound
  switchingTo: ObsSoundSource | null
  disabled: boolean
  onChoose: (source: ObsSoundSource) => void
}

/** Where OBS can get its sound here, one of them chosen. */
export function ObsSoundChoices({
  sound: { source, choices },
  switchingTo,
  disabled,
  onChoose,
}: ObsSoundChoicesProps) {
  const { t } = useTranslation('livestream')
  return (
    <div
      role="radiogroup"
      aria-label={t('obsSettings.sound.title')}
      className="grid gap-2 sm:grid-cols-2"
    >
      {choices.map((choice) => (
        <RadioCard
          key={choice}
          icon={ICONS[choice]}
          title={t(`obsSettings.sound.${choice}.title`)}
          caption={t(`obsSettings.sound.${choice}.caption`)}
          selected={source === choice}
          busy={switchingTo === choice}
          disabled={disabled}
          onSelect={() => onChoose(choice)}
          testId={`obs-sound-${choice}`}
        />
      ))}
    </div>
  )
}
