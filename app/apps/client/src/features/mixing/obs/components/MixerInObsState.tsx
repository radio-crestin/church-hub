import { useTranslation } from 'react-i18next'

import type { ObsSound } from '~/features/livestream/hooks/useObsSound'
import type { Mixer } from '../../mixers/types'
import { obsPlaysText } from '../utils/obsPlaysText'

interface MixerInObsStateProps {
  sound: ObsSound
  mixer: Mixer
  mixers: Mixer[]
  /** OBS reads this mixer's sound now. */
  isHeard: boolean
  /** It is being set up in OBS. */
  isSwitching: boolean
}

/** Whether OBS plays the desk's mixer, in a line with its dot: green while it does, orange when it should and doesn't. */
export function MixerInObsState({
  sound,
  mixer,
  mixers,
  isHeard,
  isSwitching,
}: MixerInObsStateProps) {
  const { t } = useTranslation('mixing')
  const isChosen = sound.mixer === mixer.id && sound.obsConnected
  const [dot, text] = isSwitching
    ? ['bg-line-strong', t('virtual.obs.switching')]
    : isHeard
      ? ['bg-ok', t('virtual.obs.plays')]
      : isChosen
        ? ['bg-warning', t('virtual.obs.silent')]
        : ['bg-line-strong', obsPlaysText(sound, mixers, t)]
  return (
    <p
      role="status"
      className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-sm text-fg"
      data-testid="mixer-in-obs-state"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${dot}`}
      />
      {text}
    </p>
  )
}
