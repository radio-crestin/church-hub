import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { planText } from '../../utils/planText'
import type { AlignResult } from '../types'

interface AlignResultViewProps {
  result: AlignResult
  applied: boolean
  canApply: boolean
  busy: boolean
  onApply: () => void
  onUndo: () => void
}

/** Sound in air, cm per ms. */
const CM_PER_MS = 34.3
/** Under this the two arrive together. */
const SAME_TIME_MS = 0.1

/** What align_tracks found, in words, and the console values it would set, with Apply and, once applied, Undo. */
export function AlignResultView({
  result,
  applied,
  canApply,
  busy,
  onApply,
  onUndo,
}: AlignResultViewProps) {
  const { t } = useTranslation('mixing')
  const gap = Math.abs(result.delayMs)
  const [early, late] =
    result.delayMs > 0 ? [result.a, result.b] : [result.b, result.a]
  // delay/on goes with delay/time: one line says both.
  const shown = result.plan.changes.filter((c) => c.param !== 'delay/on')
  return (
    <div
      data-testid="mixing-recordings-align-result"
      className="flex flex-col gap-3 rounded-lg bg-field px-3 py-3"
    >
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg">
        <li>
          {gap < SAME_TIME_MS
            ? t('recordings.align.together')
            : t('recordings.align.later', {
                late: late.name,
                early: early.name,
                ms: gap,
                cm: Math.round(gap * CM_PER_MS),
              })}
        </li>
        <li>
          {result.inverted
            ? t('recordings.align.inverted')
            : t('recordings.align.samePolarity')}
        </li>
        <li className="text-fg-hint tabular-nums">
          {t('recordings.align.match', {
            percent: Math.round(result.correlation * 100),
          })}
        </li>
      </ul>
      {shown.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="text-xs text-fg-label">
            {t('recordings.align.onConsole')}
          </h4>
          <ul className="flex flex-col gap-0.5 text-sm text-fg">
            {shown.map((change) => (
              <li key={`${change.target.number}-${change.param}`}>
                {planText(change.purpose, t)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.plan.manual.map((note) => (
        <p key={note.key} className="text-sm text-fg-hint">
          {planText(note, t)}
        </p>
      ))}
      {shown.length === 0 && result.plan.manual.length === 0 && (
        <p className="text-sm text-fg-hint">{t('recordings.align.nothing')}</p>
      )}
      {shown.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {applied ? (
            <>
              <span
                role="status"
                className="min-w-0 flex-1 text-sm text-fg-label"
              >
                {t('recordings.align.applied')}
              </span>
              <Button
                variant="secondary"
                data-testid="mixing-recordings-align-undo"
                disabled={busy}
                onClick={onUndo}
                className="max-md:h-11"
              >
                {t('recordings.align.undo')}
              </Button>
            </>
          ) : (
            <Button
              data-testid="mixing-recordings-align-apply"
              disabled={!canApply || busy}
              onClick={onApply}
              className="max-md:h-11"
            >
              {t('recordings.align.apply')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
