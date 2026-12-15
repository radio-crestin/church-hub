import { ChevronDown, Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { ProposalsCount } from './ProposalsCount'
import { ProposalsList } from './ProposalsList'
import { useProposalRole } from '../hooks/useProposalRole'

/**
 * Propuneri under the Control Room's queue, as on the song and Bible pages:
 * folded, its header says how many wait; open, the list. The device keeps
 * the choice.
 */
export function ControlRoomProposals() {
  const { t } = useTranslation('proposals')
  const { canPropose, canAnswer } = useProposalRole()
  const [isOpen, setOpen] = usePersistedBoolean(
    'control-room:proposals-open',
    true,
  )
  if (!canPropose && !canAnswer) return null

  return (
    <section
      aria-label={t('panel.title')}
      data-testid="proposals-panel"
      className="mt-3 flex flex-col gap-1 border-t border-line pt-3 lg:shrink-0"
    >
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-expanded={isOpen}
        data-testid="proposals-collapse-toggle"
        className="flex h-8 items-center gap-2 rounded-lg px-1 text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus max-md:h-11"
      >
        <Inbox size={16} strokeWidth={1.5} className="text-fg-label" />
        <span>{t('panel.title')}</span>
        <ProposalsCount testId="proposals-count" />
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          className={`ml-auto text-fg-label ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div
          data-testid="proposals-list"
          className="max-h-72 overflow-y-auto scrollbar-thin"
        >
          <ProposalsList />
        </div>
      )}
    </section>
  )
}
