import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QUIET_ACTION } from './proposalButtonClasses'
import { useOpenProposal } from '../hooks/useOpenProposal'
import type { ProposalTarget } from '../types'

/** Opens the proposed song or passage, without presenting it. */
export function OpenProposalButton({ target }: { target: ProposalTarget }) {
  const { t } = useTranslation('proposals')
  const open = useOpenProposal()
  return (
    <button
      type="button"
      className={`${QUIET_ACTION} gap-1`}
      data-tooltip={t(
        target.kind === 'song' ? 'actions.openSong' : 'actions.openPassage',
      )}
      onClick={() => open(target)}
      data-testid="proposal-open"
    >
      {t('actions.open')}
      <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden />
    </button>
  )
}
