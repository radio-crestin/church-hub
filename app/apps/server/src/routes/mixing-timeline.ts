import { parseChangeFilter } from './mixing-change-filter'
import {
  MixingInputError,
  MixingNotFoundError,
  type SceneKind,
} from '../service/mixing'
import { watchStatus } from '../service/mixing/changes/watch/watchers'
import { deleteLocator } from '../service/mixing/locators/deleteLocator'
import { listLocators } from '../service/mixing/locators/listLocators'
import { upsertLocator } from '../service/mixing/locators/upsertLocator'
import { sceneFileText } from '../service/mixing/scenes/sceneFile'
import {
  deleteScene,
  diffScene,
  getScene,
  importScene,
  listScenes,
  netChanges,
  renameScene,
  restoreMoment,
  restoreScene,
  takeScene,
  watchConsole,
} from '../service/mixing/tools'

const KINDS: SceneKind[] = ['snapshot', 'backup']
const MAX_NAME = 120

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new MixingInputError('The body must be JSON')
  }
}

function optionalName(body: Record<string, unknown>): string | undefined {
  const { name } = body
  if (name === undefined) return undefined
  if (typeof name !== 'string' || name.length > MAX_NAME) {
    throw new MixingInputError(
      `\`name\` is text, at most ${MAX_NAME} characters`,
    )
  }
  return name
}

function kindOf(value: unknown): SceneKind | undefined {
  if (value === undefined || value === null) return undefined
  if (KINDS.includes(value as SceneKind)) return value as SceneKind
  throw new MixingInputError('`kind` is snapshot or backup')
}

function strings(value: unknown, name: string): string[] | undefined {
  if (value === undefined) return undefined
  if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
    return value as string[]
  }
  throw new MixingInputError(`\`${name}\` is a list of text`)
}

function timeOf(value: unknown, name: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new MixingInputError(`\`${name}\` is a time in ms`)
}

/** A .scn file named after the scene, for the browser to save. */
function sceneFile(id: number): Response {
  const scene = getScene(id)
  const name = (scene.name || `${scene.kind}-${scene.id}`).replace(
    /["\\\r\n]/g,
    '',
  )
  return new Response(sceneFileText(scene), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(name)}.scn"; filename*=UTF-8''${encodeURIComponent(name)}.scn`,
    },
  })
}

async function answerScene(
  req: Request,
  url: URL,
  id: number,
  action: string | undefined,
  userId: number | null,
): Promise<Response | null> {
  switch (`${req.method} ${action ?? ''}`) {
    case 'GET ': {
      const { lines: _lines, ...scene } = getScene(id)
      return Response.json({ data: scene })
    }
    case 'PUT ': {
      const name = optionalName(await readBody(req))
      if (name === undefined) throw new MixingInputError('Give a `name`')
      const scene = renameScene(id, name)
      if (!scene) throw new MixingNotFoundError('No such snapshot or backup')
      return Response.json({ data: scene })
    }
    case 'DELETE ':
      if (!deleteScene(id)) {
        throw new MixingNotFoundError('No such snapshot or backup')
      }
      return Response.json({ data: { deleted: id } })
    case 'GET diff': {
      const against = url.searchParams.get('against') ?? 'now'
      const other = against === 'now' ? 'now' : Number(against)
      if (other !== 'now' && !Number.isInteger(other)) {
        throw new MixingInputError('`against` is now or a scene id')
      }
      return Response.json({ data: await diffScene(id, other) })
    }
    case 'POST restore': {
      const body = await readBody(req)
      const result = await restoreScene(
        id,
        {
          strips: strings(body.strips, 'strips'),
          categories: strings(body.categories, 'categories'),
          dryRun: body.dryRun === true,
        },
        { source: 'operator', reason: null, userId },
      )
      return Response.json(
        { data: result },
        { status: result.failed ? 502 : 200 },
      )
    }
    case 'GET file':
      return sceneFile(id)
    default:
      return null
  }
}

async function answerLocator(
  req: Request,
  id: number,
): Promise<Response | null> {
  if (req.method === 'DELETE') {
    if (!deleteLocator(id)) throw new MixingNotFoundError('No such locator')
    return Response.json({ data: { deleted: id } })
  }
  if (req.method !== 'PUT') return null
  const body = await readBody(req)
  const name = optionalName(body)
  const at = timeOf(body.at, 'at')
  if (name === undefined && at === undefined) {
    throw new MixingInputError('Give a `name` or an `at`')
  }
  return Response.json({ data: upsertLocator({ id, name, at }) })
}

/**
 * /api/mixing: the Changes view's diffs and moments, snapshots and console
 * backups (`scenes`), locators and who watches the console.
 */
export async function answerMixingTimeline(
  req: Request,
  url: URL,
  userId: number | null,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const scene =
    /^\w+ \/api\/mixing\/scenes\/(\d+)(?:\/(diff|restore|file))?$/.exec(route)
  if (scene) return answerScene(req, url, Number(scene[1]), scene[2], userId)
  const locator = /^\w+ \/api\/mixing\/locators\/(\d+)$/.exec(route)
  if (locator) return answerLocator(req, Number(locator[1]))
  switch (route) {
    case 'GET /api/mixing/changes/diff':
      return Response.json({ data: netChanges(parseChangeFilter(url)) })
    case 'POST /api/mixing/changes/moment': {
      const at = timeOf((await readBody(req)).at, 'at')
      if (at === undefined) throw new MixingInputError('Give an `at`')
      const result = await restoreMoment(at, {
        source: 'operator',
        reason: null,
        userId,
      })
      return Response.json({ data: result })
    }
    case 'GET /api/mixing/scenes':
      return Response.json({
        data: listScenes({
          kind: kindOf(url.searchParams.get('kind') ?? undefined),
          consoleId: url.searchParams.get('consoleId') ?? undefined,
        }),
      })
    case 'POST /api/mixing/scenes': {
      const body = await readBody(req)
      const scene = await takeScene({
        kind: kindOf(body.kind) ?? 'snapshot',
        name: optionalName(body),
        origin: body.capture === true ? 'capture' : 'manual',
      })
      return Response.json({ data: scene }, { status: 201 })
    }
    case 'POST /api/mixing/scenes/import': {
      const body = await readBody(req)
      if (typeof body.text !== 'string') {
        throw new MixingInputError("`text` is the file's contents")
      }
      const consoleId = body.consoleId
      if (
        consoleId !== undefined &&
        consoleId !== null &&
        typeof consoleId !== 'string'
      ) {
        throw new MixingInputError("`consoleId` is a saved console's id")
      }
      const scene = importScene({
        text: body.text,
        kind: kindOf(body.kind),
        name: optionalName(body),
        fallbackName:
          typeof body.fileName === 'string'
            ? body.fileName.replace(/\.scn$/i, '').slice(0, MAX_NAME)
            : undefined,
        consoleId: consoleId as string | null | undefined,
      })
      return Response.json({ data: scene }, { status: 201 })
    }
    case 'GET /api/mixing/locators':
      return Response.json({ data: listLocators() })
    case 'POST /api/mixing/locators': {
      const body = await readBody(req)
      return Response.json(
        {
          data: upsertLocator({
            name: optionalName(body) ?? '',
            at: timeOf(body.at, 'at'),
          }),
        },
        { status: 201 },
      )
    }
    case 'GET /api/mixing/watch':
      return Response.json({ data: watchStatus() })
    case 'POST /api/mixing/watch': {
      const body = await readBody(req)
      const { holder, seconds } = body
      if (
        typeof holder !== 'string' ||
        holder === '' ||
        typeof seconds !== 'number'
      ) {
        throw new MixingInputError('Give a `holder` and `seconds` (0 stops)')
      }
      watchConsole(holder, seconds)
      return Response.json({ data: watchStatus() })
    }
    default:
      return null
  }
}
