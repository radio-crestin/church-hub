import { ProposalError } from './ProposalError'
import { proposalLimiter } from './proposalLimiter'
import { proposalsChanged } from './proposalsChanged'
import { resolveProposalTarget } from './resolveProposalTarget'
import { PROPOSAL_NOTE_MAX, type ProposalRecord } from './types'
import { upsertProposal } from './upsertProposal'
import { upsertProposalCard } from '../chat'

export interface CreateProposalInput {
  target: unknown
  note?: unknown
  proposedBy: { userId: number; name: string }
}

/**
 * Sends a song, a slide or a passage to the control room, waiting for the
 * operator, with its card in the chat's first room; at most 10 a person in
 * 10 minutes.
 * @throws ProposalError 400/404 for the target or note, 429 past the cap
 */
export function createProposal(input: CreateProposalInput): ProposalRecord {
  const key = String(input.proposedBy.userId)
  const retryAfter = proposalLimiter.retryAfter(key)
  if (retryAfter > 0) {
    throw new ProposalError(429, 'Too many proposals', retryAfter)
  }
  const resolved = resolveProposalTarget(input.target)
  const proposal: ProposalRecord = {
    id: crypto.randomUUID(),
    ...resolved,
    note: parseNote(input.note),
    proposedBy: input.proposedBy,
    state: 'waiting',
    createdAt: Date.now(),
    decidedAt: null,
    decidedBy: null,
  }
  upsertProposal(proposal)
  upsertProposalCard(proposal)
  proposalLimiter.record(key)
  proposalsChanged()
  return proposal
}

function parseNote(note: unknown): string | null {
  if (note === undefined || note === null) return null
  if (typeof note !== 'string') throw new ProposalError(400, 'note is text')
  const trimmed = note.trim()
  if (trimmed.length > PROPOSAL_NOTE_MAX) {
    throw new ProposalError(
      400,
      `A note has at most ${PROPOSAL_NOTE_MAX} characters`,
    )
  }
  return trimmed || null
}
