import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { RunRow } from './RunRow'
import { useAutomationRuns } from '../../hooks/useAutomationRuns'
import { useSentences } from '../../hooks/useSentences'
import { byDay } from '../../utils/byDay'
import { dayOf } from '../../utils/dayOf'
import { ReadFailed } from '../ReadFailed'

/** What the automations did, day by day, the newest first. */
export function RunsList() {
  const { t, i18n } = useTranslation('automations')
  const { hasPermission } = usePermissions()
  const sentences = useSentences()
  const { data, isError, refetch, hasNextPage, fetchNextPage, isFetching } =
    useAutomationRuns()

  if (isError && !data) {
    return <ReadFailed text={t('did.loadFailed')} onRetry={refetch} />
  }
  if (!data) return null
  const days = byDay(data.pages.flatMap((page) => page.runs))
  if (days.length === 0) {
    return <p className="py-4 text-sm text-fg-hint">{t('did.empty')}</p>
  }

  return (
    <>
      {days.map((runs) => {
        const at = runs[0]?.at ?? 0
        const { recent, date } = dayOf(at, i18n.language)
        return (
          <section key={new Date(at).toDateString()}>
            <h3 className="pt-3 text-xs font-medium text-fg-label first-letter:uppercase">
              {recent ? t(`did.days.${recent}`) : date}
            </h3>
            <ul>
              {runs.map((run) => (
                <RunRow
                  key={run.id}
                  run={run}
                  context={sentences(
                    run.result.kind === 'mixer' ? run.result.mixer : null,
                  )}
                  canUndo={hasPermission('mixing.control')}
                />
              ))}
            </ul>
          </section>
        )
      })}
      {hasNextPage && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isFetching}
          onClick={() => fetchNextPage()}
          className="my-2 w-full"
        >
          {t('did.more')}
        </Button>
      )}
    </>
  )
}
