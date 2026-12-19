import { ProposalRequestError } from '~/features/proposals/service/proposalsApi'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import type {
  ProgramChangeInput,
  ProgramProposal,
  ProgramProposalState,
} from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<ApiResponse<T>>(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (body.error) throw new ProposalRequestError(body.error, status)
  return body.data as T
}

const query = (state?: ProgramProposalState) => (state ? `?state=${state}` : '')

/** Every program's proposals: everyone's for an approver, else one's own. */
export const getProgramProposals = (state?: ProgramProposalState) =>
  call<ProgramProposal[]>(`/api/program-proposals${query(state)}`)

/** One program's proposals, as the caller may see them. */
export const getScheduleProposals = (scheduleId: number) =>
  call<ProgramProposal[]>(`/api/schedules/${scheduleId}/proposals`)

export const proposeProgramChange = (input: {
  scheduleId: number
  change: ProgramChangeInput
  note?: string
}) =>
  call<ProgramProposal>(`/api/schedules/${input.scheduleId}/proposals`, {
    method: 'POST',
    body: JSON.stringify({ change: input.change, note: input.note }),
  })

export const withdrawProgramProposal = (id: string) =>
  call<{ ok: boolean }>(`/api/program-proposals/${id}`, { method: 'DELETE' })

export const approveProgramProposal = (id: string) =>
  call<ProgramProposal>(`/api/program-proposals/${id}/approve`, {
    method: 'POST',
  })

/** Approves every change waiting on a program; the stale ones stay waiting. */
export const approveAllProgramProposals = (scheduleId: number) =>
  call<{ approved: ProgramProposal[]; stale: ProgramProposal[] }>(
    `/api/schedules/${scheduleId}/proposals/approve`,
    { method: 'POST' },
  )

export const rejectProgramProposal = ({
  id,
  reason,
}: {
  id: string
  reason?: string
}) =>
  call<ProgramProposal>(`/api/program-proposals/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
