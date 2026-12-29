import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { usePlayingMixerId } from '~/features/mixing/mixers/virtual/hooks/usePlayingMixerId'
import { planText } from '~/features/mixing/utils/planText'
import { Button } from '~/ui/button/Button'
import type { ObsSound } from '../../../hooks/useObsSound'

interface ObsSoundNotesProps {
  sound: ObsSound
  canSetup: boolean
  busy: boolean
  /** What waits is forgotten: OBS keeps the sound it plays. */
  onKeep: () => void
}

/** What to know before changing OBS's sound: what waits, what stops it, what OBS plays by itself. */
export function ObsSoundNotes({
  sound: { source, playsOwn, obsConnected, live, waiting, problem, own },
  canSetup,
  busy,
  onKeep,
}: ObsSoundNotesProps) {
  const { t } = useTranslation('livestream')
  const playing = usePlayingMixerId()
  const { t: tMixing } = useTranslation('mixing')
  const hint = !canSetup
    ? 'needsSetup'
    : !obsConnected
      ? 'connectFirst'
      : live && !waiting
        ? 'live'
        : null
  const ownSound = own?.map(({ name }) => name).join(', ')
  return (
    <div className="mt-2 space-y-2 text-sm text-fg-body empty:hidden">
      {waiting && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-field px-3 py-2"
          data-testid="obs-sound-waiting"
        >
          <p>
            {t('obsSettings.sound.waiting', {
              name: t(`obsSettings.sound.${waiting}.title`),
            })}
          </p>
          {canSetup && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={onKeep}
              data-testid="obs-sound-keep"
            >
              {t('obsSettings.sound.keep')}
            </Button>
          )}
        </div>
      )}
      {(playsOwn || (ownSound && source !== 'church-hub')) && (
        <p data-testid="obs-sound-own">
          {playsOwn
            ? t('obsSettings.sound.playsOwn')
            : t('obsSettings.sound.own', { names: ownSound })}
        </p>
      )}
      {problem && (
        <p
          className={source === 'church-hub' ? 'text-warning' : 'text-fg-hint'}
          data-testid="obs-sound-problem"
        >
          {planText(problem, tMixing)}{' '}
          {problem.key === 'obsSound.emptyMix' && (
            <Link
              to="/mixing"
              search={{ mixer: playing }}
              className="font-medium underline"
            >
              {t('obsSettings.sound.open')}
            </Link>
          )}
        </p>
      )}
      {hint && (
        <p className="text-xs text-fg-hint" data-testid="obs-sound-hint">
          {t(`obsSettings.sound.${hint}`)}
        </p>
      )}
    </div>
  )
}
