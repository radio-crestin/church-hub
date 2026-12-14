import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  createProposal,
  decideProposal,
  findProposal,
  listProposals,
  PROPOSAL_OUTCOMES,
  ProposalError,
  type ProposalOutcome,
  withdrawProposal,
  withVerses,
} from '../service/proposals'
import { getUserById } from '../service/users/users'

type HandleCors = (req: Request, res: Response) => Response
type Respond = (status: number, payload: unknown) => Response

const PROPOSE = 'control_room.propose'
const ANSWER = 'control_room.control'
/** What a proposal shows needs the same permission as the library it is from. */
const VIEW = { song: 'songs.view', bible: 'bible.view' } as const
type TargetKind = keyof typeof VIEW
const isTargetKind = (kind: unknown): kind is TargetKind =>
  kind === 'song' || kind === 'bible'

const PROPOSAL_PATH = /^\/api\/proposals\/([\w-]{1,64})$/
const ANSWER_PATH = /^\/api\/proposals\/([\w-]{1,64})\/(accept|dismiss)$/

/**
 * Proposals to the control room: who may propose (`control_room.propose`)
 * sends a song, a slide or a passage and sees their own; who may present
 * (`control_room.control`) sees everyone's and answers them. A song's
 * proposal also needs `songs.view`, a passage's `bible.view`, to send, see
 * or answer it.
 *
 * - GET    /api/proposals              this service day's, newest first
 * - POST   /api/proposals              propose `{ target, note? }`
 * - DELETE /api/proposals/:id          withdraw one's own, while it waits
 * - POST   /api/proposals/:id/accept   `{ outcome: presented | queued }`
 * - POST   /api/proposals/:id/dismiss
 *
 * Every change pings `proposals_changed` over the WebSocket.
 */
export async function handleProposalRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (pathname !== '/api/proposals' && !pathname.startsWith('/api/proposals/'))
    return null

  const respond: Respond = (status, payload) =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: retryHeaders(payload),
      }),
    )
  if (!context) return respond(401, { error: 'Unauthorized' })

  try {
    return await route(req, pathname, context, respond)
  } catch (error) {
    if (!(error instanceof ProposalError)) throw error
    return respond(error.status, {
      error: error.message,
      retryAfter: error.retryAfter,
    })
  }
}

async function route(
  req: Request,
  pathname: string,
  context: RequestContext,
  respond: Respond,
): Promise<Response | null> {
  const may = (permission: typeof PROPOSE | typeof ANSWER) =>
    requirePermission(permission)(context) === null
  const forbidden = (permission: string) =>
    respond(403, {
      error: 'Forbidden',
      message: `Missing permission: ${permission}`,
    })
  const sees = (kind: TargetKind) =>
    requirePermission(VIEW[kind])(context) === null
  const proposer = may(PROPOSE) ? context.userId : undefined
  const list = (proposedBy: number | null) =>
    listProposals(proposedBy)
      .filter((proposal) => sees(proposal.target.kind))
      .map(withVerses)

  if (pathname === '/api/proposals' && req.method === 'GET') {
    if (may(ANSWER)) return respond(200, { data: list(null) })
    if (!proposer) return forbidden(PROPOSE)
    return respond(200, { data: list(proposer) })
  }

  if (pathname === '/api/proposals' && req.method === 'POST') {
    if (!proposer) return forbidden(PROPOSE)
    const body = (await readJson(req)) as { target?: unknown; note?: unknown }
    const kind = (body.target as { kind?: unknown } | undefined)?.kind
    if (isTargetKind(kind) && !sees(kind)) return forbidden(VIEW[kind])
    const proposal = createProposal({
      target: body.target,
      note: body.note,
      proposedBy: { userId: proposer, name: userName(proposer) },
    })
    return respond(201, { data: withVerses(proposal) })
  }

  const withdrawId = pathname.match(PROPOSAL_PATH)?.[1]
  if (withdrawId && req.method === 'DELETE') {
    if (!proposer) return forbidden(PROPOSE)
    withdrawProposal(withdrawId, proposer)
    return respond(200, { data: { ok: true } })
  }

  const [, answerId, action] = pathname.match(ANSWER_PATH) ?? []
  if (answerId && req.method === 'POST') {
    if (!may(ANSWER)) return forbidden(ANSWER)
    const kind = findProposal(answerId)?.target.kind
    if (kind && !sees(kind)) return forbidden(VIEW[kind])
    const state = action === 'dismiss' ? 'dismissed' : await readOutcome(req)
    if (!state) {
      return respond(400, { error: 'outcome must be presented or queued' })
    }
    const decided = decideProposal(answerId, state, userName(context.userId))
    return respond(200, { data: withVerses(decided) })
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

async function readOutcome(req: Request): Promise<ProposalOutcome | null> {
  const outcome = (await readJson(req)).outcome as ProposalOutcome
  return PROPOSAL_OUTCOMES.includes(outcome) ? outcome : null
}

/** JSON, and a 429's `Retry-After`. */
function retryHeaders(payload: unknown): Record<string, string> {
  const retryAfter = (payload as { retryAfter?: number }).retryAfter
  return {
    'Content-Type': 'application/json',
    ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
  }
}
