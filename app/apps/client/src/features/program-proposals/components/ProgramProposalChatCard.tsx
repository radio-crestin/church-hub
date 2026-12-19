import { useNavigate } from '@tanstack/react-router'
import { ListChecks } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ProgramProposalStateLine } from './ProgramProposalStateLine'
import { useProgramProposals } from '../hooks/useProgramProposals'
import type { ProgramProposalCard } from '../types'
import { changeSummary } from '../utils/changeSummary'

/**
 * A proposed change to a program as a message in the chat: the change, its
 * note and how it stands; Open leads to the program, where it is answered.
 */
export function ProgramProposalChatCard({
  proposal,
}: {
  proposal: ProgramProposalCard
}) {
  const { t } = useTranslation('schedules')
  const navigate = useNavigate()
  const { data: proposals } = useProgramProposals()
  const shown = proposals?.find((p) => p.id === proposal.id) ?? proposal

  return (
    <div
      data-testid="chat-program-proposal-card"
      data-state={shown.state}
      className="flex w-full max-w-sm flex-col gap-2 rounded-lg border border-line bg-panel px-3 py-2.5"
    >
      <div className="flex items-start gap-2">
        <ListChecks
          size={16}
          strokeWidth={1.5}
          aria-hidden
          className="mt-0.5 shrink-0 text-fg-label"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-fg-label">
            {t('proposals.card.label', { program: shown.scheduleTitle })}
          </p>
          <p className="text-sm text-fg break-words">
            {changeSummary(t, shown.change)}
          </p>
          {shown.note && (
            <p className="text-xs text-fg-label break-words">“{shown.note}”</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <ProgramProposalStateLine proposal={shown} />
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            navigate({
              to: '/schedules/$scheduleId',
              params: { scheduleId: String(shown.scheduleId) },
            })
          }
          data-testid="chat-program-proposal-open"
        >
          {t('proposals.card.open')}
        </Button>
      </div>
    </div>
  )
}
