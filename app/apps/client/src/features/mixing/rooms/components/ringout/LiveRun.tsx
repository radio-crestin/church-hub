import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { GainBar } from './GainBar'
import { RingSpectrum } from './RingSpectrum'
import { RunEvents } from './RunEvents'
import type { MixState } from '../../../types'
import { liveEvents } from '../../ringout/liveEvents'
import { notchesSoFar } from '../../ringout/notchesSoFar'
import { raiseLabelKey } from '../../ringout/raiseLabelKey'
import { routeLabel } from '../../ringout/routeLabel'
import type { RingOutProgress, RingOutView } from '../../ringout/types'

/** However a run is set up, the gain never goes above this (the server's HARD_MAX_DB). */
const HARD_MAX_DB = 6

interface LiveRunProps {
  run: RingOutView & { progress: RingOutProgress }
  /** Where it began and its limit, when this page started it. */
  limits: { startDb: number; maxDb: number } | undefined
  mix: MixState | undefined
  canControl: boolean
  stopping: boolean
  onStop: () => void
}

/** A ring-out as it runs: the mic's spectrum under the notches so far, the gain against its limit, and each ring. */
export function LiveRun({
  run,
  limits,
  mix,
  canControl,
  stopping,
  onStop,
}: LiveRunProps) {
  const { t } = useTranslation('mixing')
  const { progress } = run
  const events = liveEvents(progress.events)
  const route = routeLabel(run, mix, t)

  return (
    <div className="flex flex-col gap-4" data-testid="room-ringout-live">
      <p className="text-sm text-fg">{route}</p>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,30rem)_minmax(14rem,18rem)]">
        <RingSpectrum
          micChannel={run.micChannel}
          notches={notchesSoFar(events)}
          rings={progress.step?.rings.map((ring) => ring.hz)}
          label={t('rooms.ringout.listening.spectrum', { route })}
        />
        <div className="flex flex-col gap-4">
          <GainBar
            label={t(raiseLabelKey(run.raise, run.into))}
            startDb={limits?.startDb}
            nowDb={progress.levelDb}
            maxDb={limits?.maxDb ?? HARD_MAX_DB}
          />
          <p
            className="flex justify-between gap-2 text-sm"
            data-testid="room-ringout-mic-level"
          >
            <span className="text-fg-label">
              {t('rooms.ringout.listening.micPeak')}
            </span>
            <span className="text-fg tabular-nums">
              {progress.step
                ? t('rooms.ringout.dbfs', { db: progress.step.peakDbfs })
                : '–'}
            </span>
          </p>
          {canControl && (
            <Button
              variant="secondary"
              size="sm"
              className="w-fit max-md:h-11"
              disabled={stopping}
              onClick={onStop}
              data-testid="room-ringout-stop"
            >
              {t('rooms.ringout.listening.stop')}
              <KeyboardShortcutBadge shortcut="Escape" />
            </Button>
          )}
        </div>
      </div>
      {/* Each ring is said as it comes: the operator watches the room, not the screen. */}
      <div aria-live="polite">
        <RunEvents events={events} />
      </div>
    </div>
  )
}
