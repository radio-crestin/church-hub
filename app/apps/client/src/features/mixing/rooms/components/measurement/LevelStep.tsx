import { CircleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { StepCard } from './StepCard'
import { MixingNotice } from '../../../components/MixingNotice'
import type { CaptureSetup, LevelCheck } from '../../capture/types'
import { useRoomAction } from '../../hooks/useRoomAction'

interface LevelStepProps {
  setup: CaptureSetup | undefined
  canControl: boolean
}

const SECONDS = 3

/** Step 2: the mic heard on the console's meter (or the interface's sound card) for a few seconds, with the gain that would suit it. */
export function LevelStep({ setup, canControl }: LevelStepProps) {
  const { t } = useTranslation('mixing')
  const check = useRoomAction<object, LevelCheck>('capture_level_check')
  const configure = useRoomAction<object>('capture_configure_mixer_input')
  // An interface's gain and phantom are set by hand: there is nothing to configure first.
  const ready =
    setup?.route === 'usb-interface' || Boolean(setup?.mixer?.configuredAt)
  const last = check.data ?? setup?.lastLevelCheck
  const error = check.error ?? configure.error
  // An interface's gain is turned by hand: say how far, as the console's gets a button.
  const turn = check.data?.gainChangeDb

  return (
    <StepCard
      number={2}
      title={t('rooms.measure.level.title')}
      hint={t('rooms.measure.level.hint')}
      testId="room-measure-level"
    >
      {!ready && (
        <p className="text-sm text-fg-hint">{t('rooms.measure.level.first')}</p>
      )}
      {last && (
        <p className="text-sm text-fg" data-testid="room-level-result">
          <span className="font-semibold">
            {t(`lineCheck.verdicts.${last.verdict}`)}
          </span>
          {' · '}
          {t('rooms.measure.level.peak', { db: last.peakDbfs.toFixed(1) })}
        </p>
      )}
      {turn !== undefined && turn !== 0 && (
        <p className="text-sm text-fg" data-testid="room-level-turn">
          {t(
            turn > 0
              ? 'rooms.measure.level.turnUp'
              : 'rooms.measure.level.turnDown',
            { db: Math.abs(turn) },
          )}
        </p>
      )}
      {error && (
        <MixingNotice icon={CircleAlert} testId="room-level-error">
          {error.message}
        </MixingNotice>
      )}
      {canControl && setup && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={check.data?.verdict === 'ok' ? 'secondary' : 'primary'}
            className="max-md:h-11"
            disabled={!ready || check.isPending}
            onClick={() =>
              check.mutate({ setupId: setup.id, seconds: SECONDS })
            }
            data-testid="room-level-check"
          >
            {check.isPending
              ? t('rooms.measure.level.listening')
              : t('rooms.measure.level.listen', { n: SECONDS })}
          </Button>
          {check.data?.suggestedGainDb !== undefined && (
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              disabled={configure.isPending}
              onClick={() =>
                configure.mutate(
                  { setupId: setup.id, gainDb: check.data?.suggestedGainDb },
                  { onSuccess: () => check.reset() },
                )
              }
              data-testid="room-level-gain"
            >
              {t('rooms.measure.level.setGain', {
                db: check.data.suggestedGainDb,
              })}
            </Button>
          )}
        </div>
      )}
    </StepCard>
  )
}
