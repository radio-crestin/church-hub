import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ProposalPictures } from './ProposalPictures'
import { ProposalValues } from './ProposalValues'
import { MixerTag } from '../../../mixers/components/MixerTag'
import { mixingErrorKey } from '../../../utils/mixingErrorKey'
import type { MixProposal } from '../../proposalTypes'

interface ProposalCardProps {
  proposal: MixProposal
  /** The connected console's id: a console proposal applies only there. */
  mixerId: string | null
  isConnected: boolean
  canControl: boolean
  onDecide: (decision: 'apply' | 'dismiss') => void
  deciding: boolean
  error: unknown
}

/**
 * One agent proposal: the mixer it is for (a grey tag), what and why, the
 * evidence, its values, and Apply or Dismiss while it waits. One for a
 * console that isn't connected, or for its Host FX slots, can only be
 * dismissed for now, and says why.
 */
export function ProposalCard({
  proposal,
  mixerId,
  isConnected,
  canControl,
  onDecide,
  deciding,
  error,
}: ProposalCardProps) {
  const { t } = useTranslation('mixing')
  const { target } = proposal
  const otherConsole = target.kind === 'console' && target.id !== mixerId
  // A Host FX slot belongs to the console it is routed on.
  const otherSlots = proposal.changes.some(
    (c) => c.target.kind === 'hostfx' && c.target.console !== mixerId,
  )
  const blocked = otherConsole
    ? t('agents.proposals.otherConsole', {
        name: target.name ?? t('mixers.console'),
      })
    : otherSlots
      ? t('agents.proposals.otherConsoleSlots')
      : null
  const pending = proposal.status === 'pending'

  return (
    <li
      data-testid="mixing-proposal"
      data-proposal-id={proposal.id}
      data-status={proposal.status}
      data-mixer={target.kind}
      className="flex flex-col gap-1.5 rounded-xl border border-line bg-panel px-3 py-2"
    >
      <p className="text-sm text-fg">
        <MixerTag
          kind={target.kind}
          name={target.name}
          showName={otherConsole}
          className="mr-1.5 align-[1px]"
        />
        {proposal.reason}
      </p>
      <p className="text-xs text-fg-hint">
        {t('agents.proposals.from', {
          agent: proposal.agent ?? t('agents.map.anAgent'),
        })}
        {proposal.step !== null &&
          ` ${t('agents.map.step', { step: proposal.step })}`}
      </p>
      {proposal.evidence && (
        <p
          className="text-sm text-fg-hint"
          data-testid="mixing-proposal-evidence"
        >
          {proposal.evidence}
        </p>
      )}
      <ProposalValues
        changes={proposal.changes}
        isConnected={isConnected}
        testId="mixing-proposal-values"
      />
      {pending && isConnected && target.kind === 'console' && !otherConsole && (
        <ProposalPictures changes={proposal.changes} />
      )}
      {pending && blocked && (
        <p
          className="text-sm text-fg-hint"
          data-testid="mixing-proposal-blocked"
        >
          {blocked}
        </p>
      )}
      {pending && canControl && (
        <div className="flex flex-wrap items-center gap-1">
          {!blocked && (
            <Button
              size="sm"
              onClick={() => onDecide('apply')}
              disabled={deciding}
              data-testid="mixing-proposal-apply"
              className="max-md:h-11"
            >
              {t(
                target.kind === 'virtual'
                  ? 'mixers.applyVirtual'
                  : 'mixers.applyConsole',
              )}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDecide('dismiss')}
            disabled={deciding}
            data-testid="mixing-proposal-dismiss"
            className="max-md:h-11"
          >
            {t('agents.map.dismiss')}
          </Button>
        </div>
      )}
      {proposal.status === 'applied' && (
        <p
          className="text-sm text-fg-hint"
          data-testid="mixing-proposal-applied"
        >
          {t('agents.proposals.applied')}
          {proposal.skipped > 0 &&
            ` ${t('agents.map.skipped', { count: proposal.skipped })}`}
        </p>
      )}
      {proposal.status === 'dismissed' && (
        <p className="text-sm text-fg-hint">
          {t('agents.proposals.dismissed')}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-sm text-fg-hint">
          {t(mixingErrorKey(error))}
        </p>
      )}
    </li>
  )
}
