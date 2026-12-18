import { Crosshair, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixState } from '../../../hooks/useMixState'
import { MixerTag } from '../../../mixers/components/MixerTag'
import { mixValueText } from '../../../utils/mixValueText'
import { paramLabel } from '../../../utils/paramLabel'
import { targetLabel } from '../../../utils/targetLabel'
import { useMapHighlight } from '../../hooks/useMapHighlight'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'

interface MapBarProps {
  isConnected: boolean
  canControl: boolean
}

/**
 * Map mode: what an agent (or a playbook step) is about to touch, under the
 * control bar. Its controls are outlined on the strips; proposed values wait
 * here for Apply or Dismiss, and nothing is written before.
 */
export function MapBar({ isConnected, canControl }: MapBarProps) {
  const { t } = useTranslation('mixing')
  const highlight = useMapHighlight(isConnected)
  const mix = useMixState(isConnected).data
  const decide = useMixingToolAction<{ id: string; decision: string }>(
    'map',
    'app_map_decide',
  )
  const clear = useMixingToolAction('map', 'map_clear')
  if (!highlight) return null

  const agent = highlight.agent ?? t('agents.map.anAgent')
  const pending = highlight.status === 'pending'
  const items =
    highlight.changes.length > 0
      ? highlight.changes.map(
          (change) =>
            `${targetLabel(change.target, mix, t)} · ${paramLabel(change.param, t)} → ${mixValueText(change.param, change.value, t)}`,
        )
      : highlight.controls.map(
          (control) =>
            `${targetLabel(control.target, mix, t)}${control.param ? ` · ${paramLabel(control.param, t)}` : ''}`,
        )

  return (
    <section
      aria-live="polite"
      data-testid="mixing-map-bar"
      data-status={highlight.status}
      className="flex flex-wrap items-start gap-3 rounded-xl border border-dashed border-line-strong bg-panel px-3 py-2"
    >
      <Crosshair
        aria-hidden="true"
        strokeWidth={1.5}
        className="mt-1 h-4 w-4 shrink-0 text-fg-label"
      />
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <p className="text-sm text-fg">
          {highlight.target && (
            <MixerTag
              kind={highlight.target.kind}
              name={highlight.target.name}
              className="mr-1.5 align-[1px]"
            />
          )}
          {t(`agents.map.status.${highlight.status}`, {
            agent,
            reason: highlight.reason,
          })}
          {highlight.step !== null && (
            <span className="text-fg-hint">
              {' '}
              {t('agents.map.step', { step: highlight.step })}
            </span>
          )}
        </p>
        <ul className="flex flex-wrap gap-1.5" data-testid="mixing-map-items">
          {items.map((item) => (
            <li
              key={item}
              className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-label tabular-nums"
            >
              {item}
            </li>
          ))}
        </ul>
        {highlight.status === 'applied' && highlight.skipped > 0 && (
          <p className="text-sm text-fg-hint" data-testid="mixing-map-skipped">
            {t('agents.map.skipped', { count: highlight.skipped })}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {pending && canControl && (
          <>
            <Button
              size="sm"
              onClick={() =>
                decide.mutate({ id: highlight.id, decision: 'apply' })
              }
              disabled={decide.isPending}
              data-testid="mixing-map-apply"
              className="max-md:h-11"
            >
              {highlight.target?.kind === 'console'
                ? t('mixers.applyConsole')
                : t('agents.map.apply')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                decide.mutate({ id: highlight.id, decision: 'dismiss' })
              }
              disabled={decide.isPending}
              data-testid="mixing-map-dismiss"
              className="max-md:h-11"
            >
              {t('agents.map.dismiss')}
            </Button>
          </>
        )}
        {!pending && canControl && (
          <button
            type="button"
            onClick={() => clear.mutate({})}
            aria-label={t('agents.map.close')}
            data-testid="mixing-map-close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11"
          >
            <X aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </button>
        )}
      </div>
      {decide.isError && (
        <p className="basis-full text-sm text-fg-hint">
          {decide.error.message}
        </p>
      )}
    </section>
  )
}
