import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { Proposal, ProposalOutcome, ProposalTargetInput } from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

/** A refused request, with its status (429: too many proposals). */
export class ProposalRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<ApiResponse<T>>(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (body.error) throw new ProposalRequestError(body.error, status)
  return body.data as T
}

/** This service day's proposals: everyone's for an operator, else one's own. */
export const getProposals = () => call<Proposal[]>('/api/proposals')

export const createProposal = (input: {
  target: ProposalTargetInput
  note?: string
}) =>
  call<Proposal>('/api/proposals', {
    method: 'POST',
    body: JSON.stringify(input),
  })

export const withdrawProposal = (id: string) =>
  call<{ ok: boolean }>(`/api/proposals/${id}`, { method: 'DELETE' })

export const acceptProposal = ({
  id,
  outcome,
}: {
  id: string
  outcome: ProposalOutcome
}) =>
  call<Proposal>(`/api/proposals/${id}/accept`, {
    method: 'POST',
    body: JSON.stringify({ outcome }),
  })

export const dismissProposal = (id: string) =>
  call<Proposal>(`/api/proposals/${id}/dismiss`, { method: 'POST' })
