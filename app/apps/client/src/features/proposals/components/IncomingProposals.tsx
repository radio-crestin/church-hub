import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { IncomingProposalRow } from './IncomingProposalRow'
import { ProposalsEmpty } from './ProposalsEmpty'
import { useControlRoomAddTarget } from '../hooks/useControlRoomAddTarget'
import { usePresentProposal } from '../hooks/usePresentProposal'
import { useProposalMutations } from '../hooks/useProposalMutations'
import { useQueueProposal } from '../hooks/useQueueProposal'
import type { Proposal } from '../types'

/** The operator's list: the proposals still waiting, newest first. */
export function IncomingProposals({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation('proposals')
  const canAdd = usePermissions().hasPermission('programs.edit')
  const { present } = usePresentProposal()
  const { queue } = useQueueProposal()
  const addTarget = useControlRoomAddTarget()
  const { dismiss } = useProposalMutations()

  if (proposals.length === 0) {
    return <ProposalsEmpty hint={t('panel.emptyHint')} />
  }
  return (
    <ul className="divide-y divide-line">
      {proposals.map((proposal) => (
        <IncomingProposalRow
          key={proposal.id}
          proposal={proposal}
          onPresent={present}
          onQueue={canAdd && queue ? queue : undefined}
          queueLabel={
            addTarget?.isProgram
              ? t('actions.addToPresentation')
              : t('actions.addToQueue')
          }
          onDismiss={(p) => dismiss.mutateAsync(p.id)}
        />
      ))}
    </ul>
  )
}
