import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import type { SyncRun } from '../types'
import { formatMs } from '../utils/formatMs'

interface SyncResultProps {
  run: SyncRun
  canControl: boolean
  applying: boolean
  onApply: (saveAs?: string) => void
  /** The profile name "Apply and save" keeps it under. */
  profileName: string
}

/** A measured test: each camera's delay, what OBS gets (before → after), and Apply. */
export function SyncResult({
  run,
  canControl,
  applying,
  onApply,
  profileName,
}: SyncResultProps) {
  const { t } = useTranslation('mixing')
  const plan = run.plan
  const sounds = plan ? [plan.audio, plan.other].filter((s) => s != null) : []
  return (
    <div data-testid="obs-sync-result" className="flex flex-col gap-3">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-fg-label">
            <th scope="col" className="py-1 pr-2 font-medium">
              {t('cameras.result.camera')}
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              {t('cameras.result.measured')}
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              {t('cameras.result.delay')}
            </th>
          </tr>
        </thead>
        <tbody>
          {run.results?.map((result) => {
            const planned = plan?.cameras.find((c) => c.name === result.name)
            return (
              <tr key={result.name} className="border-t border-line align-top">
                <td className="py-2 pr-2 text-fg-body">
                  <span className="line-clamp-1">{result.name}</span>
                  {result.problem ? (
                    <span className="block text-xs text-fg-hint">
                      {result.problem}
                    </span>
                  ) : (
                    <span className="block text-xs text-fg-hint">
                      {t(`cameras.result.confidence_${result.confidence}`)}
                      {' · '}
                      <span className="whitespace-nowrap">
                        ±{Math.round(result.jitterMs)} ms
                      </span>
                    </span>
                  )}
                </td>
                <td className="py-2 pr-2 text-right tabular-nums text-fg-body">
                  {result.problem ? '—' : formatMs(result.delayMs)}
                </td>
                <td className="py-2 text-right tabular-nums text-fg-body">
                  {planned
                    ? `${planned.renderDelayFromMs} → ${planned.renderDelayToMs} ms`
                    : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {sounds.map((sound) => (
        <p key={sound.name} className="text-sm text-fg-body tabular-nums">
          {t('cameras.result.audioOffset', {
            name: sound.name,
            from: formatMs(sound.fromMs),
            to: formatMs(sound.toMs),
          })}
        </p>
      ))}
      {run.other?.problem && (
        <p
          className="text-xs text-fg-hint"
          data-testid="obs-sync-other-problem"
        >
          {t('cameras.result.otherNotHeard', { name: run.other.name })}
        </p>
      )}
      {plan?.warnings.map((warning) => (
        <p key={warning} className="text-xs text-fg-hint">
          {warning}
        </p>
      ))}
      {run.applied ? (
        <p className="flex items-center gap-2 text-sm text-fg-label">
          <Check className="h-4 w-4 text-ok" strokeWidth={1.5} />
          {t('cameras.result.applied')}
        </p>
      ) : (
        canControl &&
        plan && (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => onApply()}
              disabled={applying}
              className="h-11 sm:h-9"
              data-testid="obs-sync-apply"
            >
              {t('cameras.result.apply')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => onApply(profileName)}
              disabled={applying}
              className="h-11 sm:h-9"
            >
              {t('cameras.result.applyAndSave', { name: profileName })}
            </Button>
          </div>
        )
      )}
    </div>
  )
}
