import {
  MIX_LAYER_PATH,
  MIXING_FOLLOW_PERMISSIONS,
} from './mixing-follow-permissions'
import { refuseSetup } from './mixing-setting-access'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import {
  MixingInputError,
  MixingNotConnectedError,
  type MixValue,
  mixValueKey,
  parseMixValue,
} from '../service/mixing'
import {
  captureDefaultMix,
  followStatus,
  type MixLayerScope,
  patchMixLayer,
  readMixLayer,
  readMixLayers,
  removeMixLayer,
  saveMixLayer,
  setFollowing,
} from '../service/mixing/follow'
import { mixingLogger } from '../service/mixing/logger'
import { getSongById } from '../service/songs/songs'

type HandleCors = (req: Request, res: Response) => Response

/** A request for something that isn't there (a song, an override). */
class NotFoundError extends Error {}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json()
    if (typeof body === 'object' && body !== null) return body
  } catch {}
  throw new MixingInputError('The body must be a JSON object')
}

/**
 * The layer a path names, its key checked: an OBS scene's name or a song's
 * id. A song must exist to get an override; removing one whose song was
 * deleted (orphaned) is allowed.
 */
function layerOf(
  pathname: string,
  songMustExist = true,
): { scope: MixLayerScope; key: string } {
  const [, scope, raw = ''] = pathname
    .replace('/api/mixing/mixes/', '')
    .match(/^(default|scene|song)(?:\/(.+))?$/) as string[]
  const key = decodeURIComponent(raw)
  if (scope === 'scene' && (!key.trim() || key.length > 256)) {
    throw new MixingInputError('A scene override needs the OBS scene’s name')
  }
  if (scope === 'song' && !/^\d+$/.test(key)) {
    throw new MixingInputError('A song override needs the song’s id')
  }
  if (scope === 'song' && songMustExist && !getSongById(Number(key))) {
    throw new NotFoundError(`No song ${key}`)
  }
  return { scope: scope as MixLayerScope, key }
}

function parseValues(body: Record<string, unknown>) {
  const { values } = body
  if (!Array.isArray(values) || values.length === 0) {
    throw new MixingInputError(
      '`values` must be a non-empty array (DELETE removes a mix)',
    )
  }
  return values.map(parseMixValue)
}

/** A parameter without a value (`{ target, param }`), checked like a value. */
function parseMixParam(raw: unknown) {
  const param = (raw as { param?: unknown } | null)?.param
  const { target } = parseMixValue({
    ...(raw as object),
    value: param === 'on' ? true : 0,
  })
  return { target, param: param as 'on' | 'level' }
}

function parsePatch(body: Record<string, unknown>) {
  const list = (field: 'set' | 'remove') => {
    const items = body[field] ?? []
    if (!Array.isArray(items)) {
      throw new MixingInputError(`\`${field}\` must be an array`)
    }
    return items
  }
  const set = list('set').map(parseMixValue)
  const remove = list('remove').map(parseMixParam)
  if (set.length + remove.length === 0) {
    throw new MixingInputError('Nothing to change: give `set` or `remove`')
  }
  return { set, remove }
}

function parseParams(body: Record<string, unknown>) {
  if (body.params === undefined) return null
  if (!Array.isArray(body.params) || body.params.length === 0) {
    throw new MixingInputError('`params` must be a non-empty array')
  }
  return body.params.map(parseMixValue)
}

type MixParamRef = Pick<MixValue, 'target' | 'param'>

const savedValues = (scope: MixLayerScope, key: string) =>
  readMixLayer(scope, key)?.values ?? []

/** What saving `after` over `before` changes: values set or changed, and parameters dropped. */
function changedParams(before: MixValue[], after: MixValue[]): MixParamRef[] {
  const keyOf = (value: MixParamRef) => mixValueKey(value.target, value.param)
  const was = new Map(before.map((value) => [keyOf(value), value.value]))
  const kept = new Set(after.map(keyOf))
  return [
    ...after.filter((value) => was.get(keyOf(value)) !== value.value),
    ...before.filter((value) => !kept.has(keyOf(value))),
  ]
}

async function answer(
  req: Request,
  url: URL,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const { pathname } = url
  // A mix applies on its own: who may change one is checked like a direct
  // write (the console's setup needs mixing.setup).
  const refuse = (params: MixParamRef[]) => refuseSetup(params, checkPermission)
  if (req.method === 'GET' && pathname === '/api/mixing/mixes') {
    return Response.json({ data: readMixLayers() })
  }
  if (
    req.method === 'POST' &&
    pathname === '/api/mixing/mixes/default/capture'
  ) {
    const body = await req.json().catch(() => ({}))
    const params = parseParams(body)
    // It writes every parameter it reads back, plus the saved ones it drops.
    const saved = savedValues('default', '')
    const refused = refuse(
      params ? [...params, ...changedParams(saved, params)] : saved,
    )
    if (refused) return refused
    return Response.json({ data: await captureDefaultMix(params) })
  }
  if (req.method === 'PUT' && MIX_LAYER_PATH.test(pathname)) {
    const { scope, key } = layerOf(pathname)
    const values = parseValues(await readJson(req))
    const refused = refuse(changedParams(savedValues(scope, key), values))
    if (refused) return refused
    return Response.json({ data: saveMixLayer(scope, key, values) })
  }
  if (req.method === 'PATCH' && MIX_LAYER_PATH.test(pathname)) {
    const { scope, key } = layerOf(pathname)
    const { set, remove } = parsePatch(await readJson(req))
    const refused = refuse([...set, ...remove])
    if (refused) return refused
    return Response.json({ data: patchMixLayer(scope, key, set, remove) })
  }
  if (req.method === 'DELETE' && MIX_LAYER_PATH.test(pathname)) {
    const { scope, key } = layerOf(pathname, false)
    if (!removeMixLayer(scope, key)) throw new NotFoundError('No such mix')
    return Response.json({ data: { removed: true } })
  }
  if (req.method === 'GET' && pathname === '/api/mixing/following') {
    return Response.json({ data: followStatus() })
  }
  if (req.method === 'PUT' && pathname === '/api/mixing/following') {
    const { following } = await readJson(req)
    if (typeof following !== 'boolean') {
      throw new MixingInputError('`following` must be true or false')
    }
    setFollowing(following)
    return Response.json({ data: followStatus() })
  }
  return null
}

function errorStatus(error: unknown): number {
  if (error instanceof MixingInputError) return 400
  if (error instanceof NotFoundError) return 404
  if (error instanceof MixingNotConnectedError) return 409
  return 500
}

const isFollowRoute = (pathname: string) =>
  pathname === '/api/mixing/mixes' ||
  pathname.startsWith('/api/mixing/mixes/') ||
  pathname === '/api/mixing/following'

/** /api/mixing/mixes and /api/mixing/following: the default mix, its overrides, and following the service. */
export async function handleMixingFollowRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  if (!isFollowRoute(url.pathname)) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    MIXING_FOLLOW_PERMISSIONS,
    checkPermission,
  )
  if (refused) return refused
  try {
    const response = await answer(req, url, checkPermission)
    return response && handleCors(req, response)
  } catch (error) {
    const status = errorStatus(error)
    if (status === 500) {
      mixingLogger.error('Mixing request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    return handleCors(req, Response.json({ error: message }, { status }))
  }
}
