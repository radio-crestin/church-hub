import { Link } from '@tanstack/react-router'
import { Plus, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState, Page, PageHeader } from '~/ui/page'
import { SegmentedTabs } from '~/ui/tabs'
import { History } from './history/History'
import { AutomationsList } from './list/AutomationsList'
import { PauseButton } from './list/PauseButton'
import { PausedNotice } from './list/PausedNotice'
import { ReadFailed } from './ReadFailed'
import { useAutomations } from '../hooks/useAutomations'
import { useMayMake } from '../hooks/useMayMake'

interface AutomationsPageProps {
  /** On a narrow window, the tab shown: what they did, or the list. */
  showsRuns: boolean
  onShowRuns: (runs: boolean) => void
}

/** Everything Church Hub does by itself, by type, and what it did lately. */
export function AutomationsPage({
  showsRuns,
  onShowRuns,
}: AutomationsPageProps) {
  const { t } = useTranslation('automations')
  const { data: state, isError, refetch } = useAutomations()
  const mayMake = useMayMake()

  return (
    <Page testId="automations">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <>
            {state && <PauseButton {...state} />}
            {mayMake.any && (
              <Link
                to="/automations"
                search={{ edit: 'new' }}
                aria-label={t('new')}
                data-testid="automation-new"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-white hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
              >
                <Plus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
                <span className="max-md:sr-only">{t('new')}</span>
              </Link>
            )}
          </>
        }
      />
      <div className="lg:hidden">
        <SegmentedTabs
          testIdPrefix="automations-tab"
          activeId={showsRuns ? 'did' : 'all'}
          onChange={(id) => onShowRuns(id === 'did')}
          tabs={[
            { id: 'all', title: t('tabs.all') },
            { id: 'did', title: t('tabs.did') },
          ]}
        />
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,27rem)]">
        <div
          className={`flex min-h-0 flex-col gap-4 lg:overflow-y-auto lg:pr-1 lg:scrollbar-thin ${showsRuns ? 'max-lg:hidden' : ''}`}
        >
          {isError && !state && (
            <ReadFailed text={t('loadFailed')} onRetry={refetch} />
          )}
          {state && <PausedNotice {...state} />}
          {state && state.items.length === 0 && !mayMake.any ? (
            <EmptyState
              panel
              icon={Workflow}
              title={t('empty.title')}
              hint={t('empty.hint')}
            />
          ) : (
            state && <AutomationsList state={state} />
          )}
        </div>
        <History className={showsRuns ? '' : 'max-lg:hidden'} />
      </div>
    </Page>
  )
}
