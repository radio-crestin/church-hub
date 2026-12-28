import { Link } from '@tanstack/react-router'
import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePlayingMixerId } from '~/features/mixing/mixers/virtual/hooks/usePlayingMixerId'
import { MonitorNowPlaying } from '~/features/mixing/monitor/components/MonitorNowPlaying'
import { errorPlanText } from '~/features/mixing/utils/errorPlanText'
import { planText } from '~/features/mixing/utils/planText'
import { Button } from '~/ui/button/Button'
import { useHearMix } from '../../../hooks/useHearMix'

interface ObsSoundListenProps {
  /** A service is live: the mix isn't started only to be heard. */
  live: boolean
  /** OBS's sound is being switched: the mix stays on. */
  switching: boolean
}

/** Church Hub's virtual mixer heard on this device before OBS is given its sound. */
export function ObsSoundListen({ live, switching }: ObsSoundListenProps) {
  const { t } = useTranslation('livestream')
  const playing = usePlayingMixerId()
  const { t: tMixing } = useTranslation('mixing')
  const { player, listen, starting, failed, running } = useHearMix(switching)
  const why = errorPlanText(failed)
  return (
    <div
      className="mt-4 space-y-3 border-t border-line pt-3"
      data-testid="obs-sound-listen"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60 text-sm">
          <p className="font-medium text-fg">
            {t('obsSettings.sound.listen.title')}
          </p>
          <p className="mt-0.5 text-fg-label">
            {t('obsSettings.sound.listen.hint')}
          </p>
          <Link
            to="/mixing"
            search={{ mixer: playing }}
            className="mt-1 flex min-h-8 w-fit items-center font-medium text-fg underline max-md:min-h-11"
            data-testid="obs-sound-open-mix"
          >
            {t('obsSettings.sound.open')}
          </Link>
        </div>
        {!player.listening && (
          <Button
            variant="secondary"
            disabled={starting || switching || (live && !running)}
            onClick={listen}
            data-testid="obs-sound-listen-start"
          >
            <Headphones
              strokeWidth={1.5}
              aria-hidden="true"
              className="mr-2 h-4 w-4"
            />
            {t('obsSettings.sound.listen.action')}
          </Button>
        )}
      </div>
      {failed !== null && (
        <p
          role="alert"
          className="text-sm text-danger"
          data-testid="obs-sound-listen-error"
        >
          {why
            ? planText(why, tMixing)
            : t('obsSettings.sound.listen.notStarted')}
        </p>
      )}
      {player.state.kind !== 'idle' && <MonitorNowPlaying player={player} />}
    </div>
  )
}
