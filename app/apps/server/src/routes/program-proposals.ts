import { proposalViewer } from './proposalViewer'
import type { RequestContext } from '../middleware/types'
import {
  APPROVE,
  approveAllProgramProposals,
  approveProgramProposal,
  canSeeProgramProposal,
  createProgramProposal,
  findProgramProposal,
  listProgramProposals,
  PROPOSE_CHANGE,
  type ProgramProposalState,
  rejectProgramProposal,
  VIEW_PROGRAMS,
  withdrawProgramProposal,
} from '../service/program-proposals'
import { ProposalError } from '../service/proposals'
import { getUserById } from '../service/users/users'

type HandleCors = (req: Request, res: Response) => Response
type Respond = (status: number, payload: unknown) => Response

const SCHEDULE_PROPOSALS = /^\/api\/schedules\/(\d+)\/proposals$/
const APPROVE_ALL = /^\/api\/schedules\/(\d+)\/proposals\/approve$/
const PROPOSAL_PATH = /^\/api\/program-proposals\/([\w-]{1,64})$/
const DECIDE_PATH =
  /^\/api\/program-proposals\/([\w-]{1,64})\/(approve|reject)$/
const STATES: readonly ProgramProposalState[] = [
  'waiting',
  'approved',
  'rejected',
]

/**
 * Changes proposed to a program: who may propose (`programs.propose`)
 * sends one and sees their own; who may approve (`programs.approve`) sees
 * everyone's and approves (applied to the program) or rejects them. Both
 * need `programs.view`.
 *
 * - GET    /api/program-proposals?state=      all programs' (pending counts)
 * - GET    /api/schedules/:id/proposals       one program's
 * - POST   /api/schedules/:id/proposals       propose `{ change, note? }`
 * - POST   /api/schedules/:id/proposals/approve  approve all its waiting ones
 * - DELETE /api/program-proposals/:id         withdraw one's own, while it waits
 * - POST   /api/program-proposals/:id/approve
 * - POST   /api/program-proposals/:id/reject  `{ reason? }`
 *
 * Every change pings `program_proposals_changed`, an approval also
 * `schedule_changed`, over the WebSocket.
 */
export async function handleProgramProposalRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  const ours =
    pathname === '/api/program-proposals' ||
    pathname.startsWith('/api/program-proposals/') ||
    SCHEDULE_PROPOSALS.test(pathname) ||
    APPROVE_ALL.test(pathname)
  if (!ours) return null

  const respond: Respond = (status, payload) =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  if (!context) return respond(401, { error: 'Unauthorized' })

  try {
    return await route(req, url, context, respond)
  } catch (error) {
    if (!(error instanceof ProposalError)) throw error
    const retry = error.retryAfter ? { retryAfter: error.retryAfter } : {}
    return respond(error.status, { error: error.message, ...retry })
  }
}

async function route(
  req: Request,
  url: URL,
  context: RequestContext,
  respond: Respond,
): Promise<Response | null> {
  const viewer = proposalViewer(context)
  const may = viewer.can
  const forbidden = (permission: string) =>
    respond(403, {
      error: 'Forbidden',
      message: `Missing permission: ${permission}`,
    })
  if (!may(VIEW_PROGRAMS)) return forbidden(VIEW_PROGRAMS)
  const approver = may(APPROVE)
  const proposer = may(PROPOSE_CHANGE) ? context.userId : undefined
  if (!approver && !proposer) return forbidden(PROPOSE_CHANGE)
  const decider = () => ({
    userId: context.userId,
    name: userName(context.userId),
  })
  const list = (scheduleId?: number) => {
    const state = url.searchParams.get('state') as ProgramProposalState | null
    if (state && !STATES.includes(state)) return null
    return listProgramProposals({
      scheduleId,
      state: state ?? undefined,
      proposedBy: approver ? undefined : proposer,
    })
  }

  const { pathname } = url
  if (pathname === '/api/program-proposals' && req.method === 'GET') {
    const data = list()
    return data
      ? respond(200, { data })
      : respond(400, { error: 'state must be waiting, approved or rejected' })
  }

  const scheduleId = Number(pathname.match(SCHEDULE_PROPOSALS)?.[1])
  if (scheduleId && req.method === 'GET') {
    const data = list(scheduleId)
    return data
      ? respond(200, { data })
      : respond(400, { error: 'state must be waiting, approved or rejected' })
  }
  if (scheduleId && req.method === 'POST') {
    if (!proposer) return forbidden(PROPOSE_CHANGE)
    const body = await readJson(req)
    const proposal = createProgramProposal({
      scheduleId,
      change: body.change,
      note: body.note,
      proposedBy: { userId: proposer, name: userName(proposer) },
    })
    return respond(201, { data: proposal })
  }

  const approveAllId = Number(pathname.match(APPROVE_ALL)?.[1])
  if (approveAllId && req.method === 'POST') {
    if (!approver) return forbidden(APPROVE)
    return respond(200, {
      data: approveAllProgramProposals(approveAllId, decider()),
    })
  }

  const withdrawId = pathname.match(PROPOSAL_PATH)?.[1]
  if (withdrawId && req.method === 'DELETE') {
    if (!proposer) return forbidden(PROPOSE_CHANGE)
    withdrawProgramProposal(withdrawId, proposer)
    return respond(200, { data: { ok: true } })
  }

  const [, decideId, action] = pathname.match(DECIDE_PATH) ?? []
  if (decideId && req.method === 'POST') {
    if (!approver) return forbidden(APPROVE)
    const found = findProgramProposal(decideId)
    if (!found || !canSeeProgramProposal(found, viewer)) {
      return respond(404, { error: 'Proposal not found' })
    }
    const decided =
      action === 'approve'
        ? approveProgramProposal(decideId, decider())
        : rejectProgramProposal(
            decideId,
            decider(),
            (await readJson(req)).reason,
          )
    return respond(200, { data: decided })
  }

  return null
}

/** Who proposed or answered, by name; an app token (no user) is the app. */
function userName(userId: number | undefined): string {
  return (userId && getUserById(userId)?.name) || 'Church Hub'
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null)
  return body && typeof body === 'object' ? body : {}
}
