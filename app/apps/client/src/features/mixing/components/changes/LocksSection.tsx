import { Hand } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { broadcastParamName } from '../../broadcast/utils/broadcastParamName'
import { useResumeMixLocks } from '../../hooks/useResumeMixLocks'
import type { MixLock, MixState } from '../../types'
import { formatClock } from '../../utils/formatClock'
import { paramLabel } from '../../utils/paramLabel'
import { targetLabel } from '../../utils/targetLabel'

interface LocksSectionProps {
  locks: MixLock[]
  mix: MixState | undefined
  canResume: boolean
}

/** What the operator holds by hand: automation leaves it alone until Resume. */
export function LocksSection({ locks, mix, canResume }: LocksSectionProps) {
  const { t, i18n } = useTranslation('mixing')
  const resume = useResumeMixLocks()
  if (locks.length === 0) return null

  return (
    <section
      data-testid="mixing-locks"
      aria-labelledby="mixing-locks-title"
      className="rounded-lg bg-field p-2"
    >
      <div className="flex items-center gap-2 px-1">
        <Hand strokeWidth={1.75} className="h-3.5 w-3.5 text-fg-label" />
        <h3
          id="mixing-locks-title"
          className="flex-1 text-sm font-medium text-fg"
        >
          {t('changes.locks.title', { count: locks.length })}
        </h3>
        {canResume && locks.length > 1 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={resume.isPending}
            onClick={() => resume.mutate('all')}
            data-testid="mixing-resume-all"
          >
            {t('changes.locks.resumeAll')}
          </Button>
        )}
      </div>
      <p className="px-1 pb-1 text-xs text-fg-hint">
        {t('changes.locks.hint')}
      </p>
      <ul>
        {locks.map((lock) => (
          <li
            key={lock.key}
            data-testid={`mixing-lock-${lock.key}`}
            className="flex min-h-10 items-center gap-2 px-1"
          >
            <p className="min-w-0 flex-1 truncate text-sm text-fg">
              {targetLabel(lock.target, mix, t)}
              <span className="text-fg-hint">
                {' · '}
                {lock.target.kind === 'broadcast'
                  ? broadcastParamName(lock.param, t)
                  : paramLabel(lock.param, t)}
                {' · '}
                <span className="tabular-nums">
                  {formatClock(lock.since, i18n.language)}
                </span>
              </span>
            </p>
            {canResume && (
              <Button
                variant="secondary"
                size="sm"
                disabled={resume.isPending}
                onClick={() => resume.mutate([lock.key])}
                data-testid={`mixing-lock-${lock.key}-resume`}
              >
                {t('changes.locks.resume')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
