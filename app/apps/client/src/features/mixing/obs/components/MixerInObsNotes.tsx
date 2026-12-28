import { useTranslation } from 'react-i18next'

import type { ObsSound } from '~/features/livestream/hooks/useObsSound'
import { Button } from '~/ui/button'
import { broadcastErrorText } from '../../broadcast/utils/broadcastErrorText'
import type { Mixer } from '../../mixers/types'
import { planText } from '../../utils/planText'

interface MixerInObsNotesProps {
  sound: ObsSound
  mixer: Mixer
  name: string
  canSetup: boolean
  busy: boolean
  /** Why the last switch, or listening here, didn't work. */
  failed: unknown
  onKeep: () => void
}

/** Under the desk's OBS line: what waits for the service to end, why OBS can't play this mixer, and what went wrong. */
export function MixerInObsNotes({
  sound: { waitingMixer, problem },
  mixer,
  name,
  canSetup,
  busy,
  failed,
  onKeep,
}: MixerInObsNotesProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="space-y-2 text-sm text-fg-body empty:hidden">
      {waitingMixer === mixer.id && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
          data-testid="mixer-in-obs-waiting"
        >
          <p>{t('virtual.obs.waiting', { name })}</p>
          {canSetup && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={onKeep}
              data-testid="mixer-in-obs-keep"
            >
              {t('virtual.obs.keep')}
            </Button>
          )}
        </div>
      )}
      {failed ? (
        <p
          role="alert"
          className="text-danger"
          data-testid="mixer-in-obs-error"
        >
          {broadcastErrorText(failed, t)}
        </p>
      ) : (
        problem && (
          <p data-testid="mixer-in-obs-problem">
            {problem.key === 'obsSound.emptyMix'
              ? t('virtual.obs.empty')
              : planText(problem, t)}
          </p>
        )
      )}
    </div>
  )
}
