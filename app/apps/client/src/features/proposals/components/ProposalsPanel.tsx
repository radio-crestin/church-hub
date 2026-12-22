import { ChevronDown, Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ProposalsCount } from './ProposalsCount'
import { ProposalsList } from './ProposalsList'

interface ProposalsPanelProps {
  isCollapsed?: boolean
  /** Wired on a computer: the header's chevron folds the panel. */
  onToggleCollapse?: () => void
}

/**
 * Propuneri beside Marcaje: the proposals waiting (or one's own), with how
 * many wait on its header, folded or open.
 */
export function ProposalsPanel({
  isCollapsed = false,
  onToggleCollapse,
}: ProposalsPanelProps) {
  const { t } = useTranslation('proposals')
  return (
    <section
      aria-label={t('panel.title')}
      data-testid="proposals-panel"
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
    >
      <div
        data-panel-header
        className="flex shrink-0 items-center border-b border-line px-3 py-2"
      >
        <div className="flex h-7 min-w-0 flex-1 items-center gap-2">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? t('panel.expand') : t('panel.collapse')}
              data-testid="proposals-collapse-toggle"
              className="-ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-fg-hint hover:bg-hover"
            >
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
              />
            </button>
          )}
          <Inbox
            className="h-4 w-4 shrink-0 text-fg-label"
            strokeWidth={1.5}
            aria-hidden
          />
          <h2 className="min-w-0 truncate text-sm font-medium text-fg">
            {t('panel.title')}
          </h2>
          <ProposalsCount testId="proposals-count" />
        </div>
      </div>
      {!isCollapsed && (
        <div
          data-testid="proposals-list"
          className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin"
        >
          <ProposalsList />
        </div>
      )}
    </section>
  )
}
