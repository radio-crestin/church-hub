import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { AnalysisEnv } from '../../analysisTypes'

interface EnvRowProps {
  /** `python` or `rust`: its name and testids. */
  env: 'python' | 'rust'
  data: AnalysisEnv | undefined
  /** Installing needs a person's allowance first. */
  canInstall: boolean
  canRemove: boolean
  onInstall: () => void
  onRemove: () => void
  busy: boolean
}

/** One of the agents' environments: its state, where it lives, and Install or Remove. */
export function EnvRow({
  env,
  data,
  canInstall,
  canRemove,
  onInstall,
  onRemove,
  busy,
}: EnvRowProps) {
  const { t } = useTranslation('mixing')
  const status = data?.status ?? 'missing'
  const installed = data?.libraries?.filter((l) => l.version).length ?? 0
  const detail =
    status === 'ready' && env === 'python'
      ? t('agents.analysis.libraries', { count: installed })
      : (data?.version ?? '')

  return (
    <div
      data-testid={`mixing-analysis-${env}`}
      data-status={status}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-3 first:border-t-0"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">
          {t(`agents.analysis.${env}`)}
        </p>
        <p className="text-sm text-fg-hint">
          {t(`agents.analysis.status.${status}`)}
          {detail && ` · ${detail}`}
        </p>
        {status === 'failed' && data?.error && (
          <p className="mt-1 break-words text-sm text-fg-hint">{data.error}</p>
        )}
        {data?.dir && status !== 'missing' && (
          <p className="mt-1 break-all font-mono text-xs text-fg-hint">
            {data.dir}
          </p>
        )}
      </div>
      {status === 'ready' || status === 'installing' ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRemove}
          disabled={!canRemove || busy || status === 'installing'}
          data-testid={`mixing-analysis-${env}-remove`}
          className="max-md:h-11"
        >
          {t('agents.analysis.remove')}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          onClick={onInstall}
          disabled={!canInstall || busy}
          data-testid={`mixing-analysis-${env}-install`}
          className="max-md:h-11"
        >
          {t(
            status === 'failed'
              ? 'agents.analysis.retry'
              : 'agents.analysis.install',
          )}
        </Button>
      )}
    </div>
  )
}
