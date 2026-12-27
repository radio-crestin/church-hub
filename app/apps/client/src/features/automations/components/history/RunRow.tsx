import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useUndoMixChange } from '~/features/mixing/hooks/useUndoMixChange'
import { formatClock } from '~/features/mixing/utils/formatClock'
import { AUTOMATION_RUNS_KEY } from '../../constants'
import type { AutomationRun } from '../../types'
import { plain } from '../../utils/bold'
import { runCause } from '../../utils/runCause'
import { runResult } from '../../utils/runResult'
import type { SentenceContext } from '../../utils/sentenceContext'
import { RichText } from '../RichText'

interface RunRowProps {
  run: AutomationRun
  context: SentenceContext
  /** This person may move the mixer, so may put it back. */
  canUndo: boolean
}

/** One time an automation acted: when, why, what it did, and its undo. */
export function RunRow({ run, context, canUndo }: RunRowProps) {
  const { t, i18n } = useTranslation('automations')
  const queryClient = useQueryClient()
  const undo = useUndoMixChange()
  const cause = runCause(run, context)
  const { did, notes } = runResult(run, context)
  const text = [cause, ...did].filter(Boolean).join(' ')

  const takeBack = (groupId: string) =>
    undo.mutate(
      { target: { groupId } },
      {
        onSettled: () =>
          queryClient.invalidateQueries({ queryKey: AUTOMATION_RUNS_KEY }),
      },
    )

  return (
    <li
      data-testid="automation-run"
      className="flex items-start gap-3 border-b border-line py-2.5 last:border-b-0"
    >
      <time
        dateTime={new Date(run.at).toISOString()}
        className="min-w-10 shrink-0 whitespace-nowrap pt-px text-xs tabular-nums leading-5 text-fg-hint"
      >
        {formatClock(run.at, i18n.language)}
      </time>
      <div className="min-w-0 flex-1 break-words text-sm leading-5">
        <RichText text={text} dim={run.undone} />
        {notes.map((note) => (
          <p key={note} className="text-fg-hint">
            {plain(note)}
          </p>
        ))}
      </div>
      {run.undone ? (
        <span className="shrink-0 text-sm leading-5 text-fg-hint">
          {t('did.undone')}
        </span>
      ) : (
        run.changeGroup !== null &&
        canUndo && (
          <button
            type="button"
            disabled={undo.isPending}
            onClick={() => takeBack(run.changeGroup as string)}
            aria-label={t('did.undoLabel', { what: plain(text) })}
            className="-my-1 shrink-0 rounded-md px-2 py-1 text-sm leading-5 text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-40 touch:-my-3 touch:min-h-11"
          >
            {t('did.undo')}
          </button>
        )
      )}
    </li>
  )
}
