import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HideSectionButton } from '~/features/workspace'
import { ProposalsCount } from './ProposalsCount'
import { ProposalsList } from './ProposalsList'

interface ProposalsPanelProps {
  /** Hides the section, where a bar beside the page can bring it back. */
  onHide?: () => void
}

/**
 * Propuneri beside Marcaje: the proposals waiting (or one's own), with how
 * many wait on its header.
 */
export function ProposalsPanel({ onHide }: ProposalsPanelProps) {
  const { t } = useTranslation('proposals')
  return (
    <section
      aria-label={t('panel.title')}
      data-testid="proposals-panel"
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
    >
      <div className="flex shrink-0 items-center border-b border-line px-3 py-2">
        <div className="flex h-7 min-w-0 flex-1 items-center gap-2">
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
        {onHide && (
          <HideSectionButton
            title={t('panel.title')}
            onHide={onHide}
            testId="proposals-hide"
          />
        )}
      </div>
      <div
        data-testid="proposals-list"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin"
      >
        <ProposalsList />
      </div>
    </section>
  )
}
