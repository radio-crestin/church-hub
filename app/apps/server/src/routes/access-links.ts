import { holdsPermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  createAccessLink,
  deleteAccessLink,
  listAccessLinks,
} from '../service/access-links'
import { getUserById } from '../service/users'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'

const logger = createLogger('access-links')

/** Who manages the users gives access as one of them. */
const ACCESS_PERMISSION: Permission = 'users.edit'
const MAX_NAME = 200

function parseCreateInput(body: unknown) {
  const { userId, name, networkOnly } = (body ?? {}) as Record<string, unknown>
  if (typeof userId !== 'number' || !Number.isInteger(userId)) return null
  if (name !== undefined && typeof name !== 'string') return null
  return {
    userId,
    name: (name ?? '').trim().slice(0, MAX_NAME),
    kind: networkOnly === true ? ('network' as const) : ('cloud' as const),
  }
}

/**
 * Whether the caller may sign others in as the user: only as someone who
 * holds no permission the caller lacks, so a link never lifts anyone above
 * who made it. An unknown user is left to the create to refuse.
 */
function mayActAs(caller: RequestContext | null, userId: number): boolean {
  const user = getUserById(userId)
  if (!user || caller?.authType === 'app') return true
  if (user.isSuperAdmin) return false
  return user.permissions.every((permission) =>
    holdsPermission(caller, permission),
  )
}

/** A failed create as its answer: no user, no cloud, or the cloud refused. */
function createFailure(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (message === 'unknown_user') {
    return Response.json(
      { error: 'No such active user', code: 'unknown_user' },
      { status: 404 },
    )
  }
  if (message === 'not_connected') {
    return Response.json(
      { error: 'not_connected', code: 'not_connected' },
      { status: 409 },
    )
  }
  logger.error(`Access link not made: ${message}`)
  return Response.json({ error: message }, { status: 502 })
}

/**
 * Access links: a link that signs whoever opens it in as one of the users,
 * with their permissions, until deleted. Through Church Hub Cloud by
 * default (it works from anywhere), or on the church network only.
 * GET    /api/access-links      → the links that work
 * POST   /api/access-links      { userId, name?, networkOnly? } → the link
 * DELETE /api/access-links/:id  → deletes it
 * All need users.edit; a link signs in only as a user who holds no
 * permission its maker lacks.
 */
export async function handleAccessLinkRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
  caller: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!pathname.startsWith('/api/access-links')) return null
  const denied = checkPermission(ACCESS_PERMISSION)
  if (denied) return denied

  if (pathname === '/api/access-links' && req.method === 'GET') {
    return Response.json({ data: await listAccessLinks() })
  }

  if (pathname === '/api/access-links' && req.method === 'POST') {
    const input = parseCreateInput(await req.json().catch(() => null))
    if (!input) {
      return Response.json(
        { error: 'userId must be a user id, name a string' },
        { status: 400 },
      )
    }
    if (!mayActAs(caller, input.userId)) {
      return Response.json(
        {
          error: 'The user holds permissions you lack',
          code: 'not_allowed',
        },
        { status: 403 },
      )
    }
    try {
      return Response.json(
        { data: await createAccessLink(input) },
        { status: 201 },
      )
    } catch (error) {
      return createFailure(error)
    }
  }

  const one = pathname.match(/^\/api\/access-links\/([\w-]+)$/)
  if (one?.[1] && req.method === 'DELETE') {
    if (!(await deleteAccessLink(one[1]))) {
      return Response.json({ error: 'No such link' }, { status: 404 })
    }
    return Response.json({ data: { deleted: true } })
  }

  return null
}
