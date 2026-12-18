import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NotchTable } from './NotchTable'
import { RingSpectrum } from './RingSpectrum'
import { RunEvents } from './RunEvents'
import { UndoResultText } from './UndoResultText'
import { ToolError } from '../../../recordings/components/ToolError'
import type { MixState } from '../../../types'
import { useRingOutAction } from '../../hooks/useRingOutAction'
import { raiseLabelKey } from '../../ringout/raiseLabelKey'
import { routeLabel } from '../../ringout/routeLabel'
import type { RingOutUndo, RingOutView } from '../../ringout/types'

interface RunOutcomeProps {
  run: RingOutView
  mix: MixState | undefined
  canControl: boolean
}

/** How a ring-out ended, in words: what it gained, where it left the gain, its notches, and Undo. */
export function RunOutcome({ run, mix, canControl }: RunOutcomeProps) {
  const { t } = useTranslation('mixing')
  const undo = useRingOutAction<{ ringOutId: string }, RingOutUndo>(
    'ringout_undo',
  )
  const db = (value: number) => t('rooms.ringout.db', { db: value })
  const route = routeLabel(run, mix, t)
  const facts: [string, string][] = run.stoppedBecause
    ? [
        [
          t('rooms.ringout.outcome.gained'),
          run.gainedDb == null
            ? t('rooms.ringout.outcome.nothingRang')
            : db(run.gainedDb),
        ],
        [
          t('rooms.ringout.outcome.firstRing'),
          run.firstRingDb == null
            ? '–'
            : t('rooms.ringout.outcome.at', { db: db(run.firstRingDb) }),
        ],
        [
          t(raiseLabelKey(run.raise, run.into)),
          t('rooms.ringout.outcome.leftAt', { db: db(run.finalDb ?? 0) }),
        ],
      ]
    : []

  return (
    <div className="flex flex-col gap-4" data-testid="room-ringout-outcome">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm text-fg">{route}</p>
        <p
          role="status"
          className="text-sm font-medium text-fg"
          data-testid="room-ringout-outcome-reason"
        >
          {t(
            `rooms.ringout.outcome.${run.state === 'interrupted' ? 'interrupted' : (run.stoppedBecause ?? 'error')}`,
          )}
        </p>
      </div>
      {facts.length > 0 && (
        <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-fg-label">{label}</dt>
              <dd className="text-fg tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,30rem)_minmax(14rem,1fr)]">
        <RingSpectrum
          micChannel={run.micChannel}
          notches={run.notches ?? []}
          label={t('rooms.ringout.listening.spectrum', { route })}
        />
        <NotchTable notches={run.notches ?? []} />
      </div>
      <RunEvents events={run.events ?? []} notRings={run.notRings} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {run.state === 'undone' ? (
          <p
            className="text-sm text-fg-label"
            data-testid="room-ringout-undone"
          >
            {t('rooms.ringout.undo.done')}
          </p>
        ) : (
          canControl && (
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              disabled={undo.isPending}
              onClick={() => undo.mutate({ ringOutId: run.ringOutId })}
              data-testid="room-ringout-undo"
            >
              {undo.isPending
                ? t('rooms.ringout.undo.undoing')
                : t('rooms.ringout.undo.label')}
            </Button>
          )
        )}
        {undo.data && <UndoResultText result={undo.data} />}
      </div>
      <ToolError error={undo.error} />
    </div>
  )
}
