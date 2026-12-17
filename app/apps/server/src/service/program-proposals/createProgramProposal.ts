import { programProposalLimiter } from './programProposalLimiter'
import { programProposalsChanged } from './programProposalsChanged'
import { resolveProgramChange } from './resolveProgramChange'
import type { ProgramProposal } from './types'
import { upsertProgramProposal } from './upsertProgramProposal'
import { upsertProposalCard } from '../chat'
import { PROPOSAL_NOTE_MAX, ProposalError } from '../proposals'
import { getScheduleById } from '../schedules'

export interface CreateProgramProposalInput {
  scheduleId: number
  change: unknown
  note?: unknown
  proposedBy: { userId: number; name: string }
}

/**
 * Proposes a change to a program, waiting for a worship team lead or an
 * admin, with its card in the chat's first room; the program itself is
 * left as it is. At most 20 a person in 10 minutes.
 * @throws ProposalError 400/404 for the change or note, 429 past the cap
 */
export function createProgramProposal(
  input: CreateProgramProposalInput,
): ProgramProposal {
  const key = String(input.proposedBy.userId)
  const retryAfter = programProposalLimiter.retryAfter(key)
  if (retryAfter > 0) {
    throw new ProposalError(429, 'Too many proposals', retryAfter)
  }
  const schedule = getScheduleById(input.scheduleId)
  if (!schedule) throw new ProposalError(404, 'Program not found')
  const proposal: ProgramProposal = {
    id: crypto.randomUUID(),
    scheduleId: schedule.id,
    scheduleTitle: schedule.title,
    change: resolveProgramChange(input.change, schedule),
    note: parseText(input.note, PROPOSAL_NOTE_MAX, 'note'),
    proposedBy: input.proposedBy,
    state: 'waiting',
    reason: null,
    createdAt: Date.now(),
    decidedAt: null,
    decidedBy: null,
  }
  upsertProgramProposal(proposal)
  upsertProposalCard({ ...proposal, title: schedule.title })
  programProposalLimiter.record(key)
  programProposalsChanged()
  return proposal
}

/**
 * Optional short text, trimmed: a note or a reason.
 * @throws ProposalError 400 when not text or too long
 */
export function parseText(
  value: unknown,
  max: number,
  name: string,
): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new ProposalError(400, `${name} is text`)
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new ProposalError(400, `A ${name} has at most ${max} characters`)
  }
  return trimmed || null
}
