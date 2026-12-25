import { useIsMutating } from '@tanstack/react-query'
import { Check, Loader2, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  PHONE_PRIMARY_ACTION,
  PHONE_PRIMARY_LABEL,
} from '~/ui/page/phonePrimaryAction'
import { CREATE_PROPOSAL_KEY } from '../hooks/proposalsQueryKey'
import { useProposalRole } from '../hooks/useProposalRole'
import { useWaitingProposal } from '../hooks/useWaitingProposal'
import { openProposeDialog } from '../store/proposeRequest'
import type { ProposeRequest } from '../types'

// The proposer's main action, as big as a thumb wants it on every screen.
const BUTTON_CLASS = `inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-white transition-colors enabled:not-aria-disabled:hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${PHONE_PRIMARY_ACTION}`

/**
 * "Propose" in a page's header, for who may propose but not present: their
 * main action, a big primary button (a filled 44px square on a phone) for
 * the song, or the verse in focus. Disabled, with `hint`, while nothing is
 * picked; "Sending…" while a proposal goes; "Proposed" while the control
 * room hasn't answered this one yet, so it isn't sent twice. Who presents
 * never sees it.
 */
export function ProposeButton({
  request,
  title,
  hint,
}: {
  request: ProposeRequest | null
  title: string
  /** Why it is disabled while there is nothing to propose. */
  hint?: string
}) {
  const { t } = useTranslation('proposals')
  const { canPropose } = useProposalRole()
  const isSending = useIsMutating({ mutationKey: CREATE_PROPOSAL_KEY }) > 0
  const isWaiting = useWaitingProposal(request?.target)
  if (!canPropose) return null

  const [Icon, label, tooltip] = isSending
    ? [Loader2, t('sending'), t('sending')]
    : isWaiting
      ? [Check, t('proposed'), t('proposedWaiting')]
      : [Send, t('propose'), request ? title : (hint ?? title)]
  return (
    <button
      type="button"
      disabled={isSending || isWaiting}
      // Nothing picked: still focusable, so its hint is read and shown.
      aria-disabled={!request || undefined}
      onClick={() => request && openProposeDialog(request)}
      data-tooltip={tooltip}
      className={BUTTON_CLASS}
      data-testid="propose-button"
      data-state={isSending ? 'sending' : isWaiting ? 'proposed' : undefined}
    >
      <Icon
        size={18}
        strokeWidth={1.5}
        className={`shrink-0 ${isSending ? 'animate-spin motion-reduce:animate-none' : ''}`}
      />
      <span className={PHONE_PRIMARY_LABEL}>{label}</span>
    </button>
  )
}
