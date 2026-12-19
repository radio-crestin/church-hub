import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { UndoResultText } from './UndoResultText'
import { MixerTag } from '../../../mixers/components/MixerTag'
import { useActiveMixerId } from '../../../mixers/hooks/useActiveMixerId'
import { ToolError } from '../../../recordings/components/ToolError'
import type { MixState } from '../../../types'
import { useRingOutAction } from '../../hooks/useRingOutAction'
import { routeLabel } from '../../ringout/routeLabel'
import type { RingOutUndo, RingOutView } from '../../ringout/types'

interface RingoutHistoryRowProps {
  run: RingOutView
  mix: MixState | undefined
  canControl: boolean
}

/** One earlier ring-out: when, which mic into which mix, its notches and gain, how it stands, and Undo. */
export function RingoutHistoryRow({
  run,
  mix,
  canControl,
}: RingoutHistoryRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const undo = useRingOutAction<{ ringOutId: string }, RingOutUndo>(
    'ringout_undo',
  )
  const activeMixerId = useActiveMixerId()
  const undoable = run.state === 'done' || run.state === 'interrupted'
  const meta = [
    new Date(run.startedAt).toLocaleString(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    run.notches &&
      t('rooms.ringout.history.notches', { count: run.notches.length }),
    run.gainedDb != null &&
      t('rooms.ringout.history.gained', {
        db: t('rooms.ringout.db', { db: run.gainedDb }),
      }),
  ].filter(Boolean)

  return (
    <li
      className="flex flex-col gap-2 py-2"
      data-testid={`room-ringout-run-${run.ringOutId}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-medium text-fg">
            {routeLabel(run, mix, t)}
          </span>
          <span className="text-xs text-fg-hint tabular-nums">
            {meta.join(' · ')}
          </span>
          {run.state === 'interrupted' && (
            <span className="text-xs text-fg-hint">
              {t('rooms.ringout.history.interrupted')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {run.mixer && (
            <MixerTag
              kind={run.mixer.kind}
              name={run.mixer.name}
              showName={run.mixer.id !== activeMixerId}
            />
          )}
          <span
            className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-label"
            data-testid="room-ringout-run-state"
          >
            {t(`rooms.ringout.state.${run.state}`)}
          </span>
          {undoable && canControl && (
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              disabled={undo.isPending}
              onClick={() => undo.mutate({ ringOutId: run.ringOutId })}
              data-testid="room-ringout-run-undo"
            >
              {undo.isPending
                ? t('rooms.ringout.undo.undoing')
                : t('rooms.ringout.undo.label')}
            </Button>
          )}
        </div>
      </div>
      {undo.data && <UndoResultText result={undo.data} />}
      <ToolError error={undo.error} />
    </li>
  )
}
