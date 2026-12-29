import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useAgentPaneLayout } from '../../agents/hooks/useAgentPaneLayout'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MixProposal } from '../../agents/proposalTypes'
import { useMixingPanes } from '../../hooks/useMixingPanes'

/** One line while something an agent proposed waits for an OK, and the way to it on Agents. */
export function WaitingProposals() {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { openIn } = useMixingPanes()
  const { sections, change } = useAgentPaneLayout()
  const { data } = useMixingTool<{ proposals: MixProposal[] }>(
    'proposals',
    'proposal_list',
  )
  const count =
    data?.proposals.filter(({ status }) => status === 'pending').length ?? 0
  if (count === 0) return null

  // Where it is answered: beside the conversation, folded open.
  const see = () => {
    const place = sections?.find(({ id }) => id === 'proposals')
    if (place && !(place.shown && place.open))
      change({ sections: [{ id: 'proposals', shown: true, open: true }] })
    openIn('agents', 'guides')
    void navigate({ to: '/mixing', search: { view: 'agents' } })
  }
  return (
    <div
      role="status"
      data-testid="mixing-agent-waiting-proposals"
      className="flex shrink-0 items-center gap-3 border-b border-line py-1.5 pr-1.5 pl-3 text-sm text-fg"
    >
      <p className="min-w-0 flex-1">{t('agent.waiting', { count })}</p>
      <Button
        size="sm"
        variant="secondary"
        className="max-md:h-11"
        onClick={see}
        data-testid="mixing-agent-see-proposals"
      >
        {t('agent.see')}
      </Button>
    </div>
  )
}
