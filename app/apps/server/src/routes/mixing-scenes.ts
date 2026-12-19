import { IMPORT_BODY_BYTES, optionalName, readBody } from './mixing-request'
import { refuseSetupRestore } from './mixing-setting-access'
import type { CheckPermission } from '../middleware/route-permissions'
import {
  MixingInputError,
  MixingNotFoundError,
  type SceneKind,
} from '../service/mixing'
import { sceneFileText } from '../service/mixing/scenes/sceneFile'
import { MAX_SCENE_NAME } from '../service/mixing/scenes/types'
import {
  deleteScene,
  diffScene,
  getScene,
  importScene,
  listScenes,
  renameScene,
  restoreScene,
  takeScene,
  undeleteScene,
} from '../service/mixing/tools'

const KINDS: SceneKind[] = ['snapshot', 'backup']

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
  checkPermission: CheckPermission,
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
      const setup = {
        withSetup: body.withSetup === true,
        dryRun: body.dryRun === true,
      }
      const refused = refuseSetupRestore(setup, checkPermission)
      if (refused) return refused
      // 200 even when the console stopped answering midway (`failed`): what was written is in the group, and Undo takes it back.
      const result = await restoreScene(
        id,
        {
          strips: strings(body.strips, 'strips'),
          categories: strings(body.categories, 'categories'),
          ...setup,
        },
        { source: 'operator', reason: null, userId },
      )
      return Response.json({ data: result })
    }
    case 'GET file':
      return sceneFile(id)
    case 'POST undelete':
      return Response.json({ data: undeleteScene(id) }, { status: 201 })
    default:
      return null
  }
}

async function importFile(req: Request): Promise<Response> {
  const body = await readBody(req, IMPORT_BODY_BYTES)
  if (typeof body.text !== 'string') {
    throw new MixingInputError("`text` is the file's contents")
  }
  const { consoleId } = body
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
        ? body.fileName.replace(/\.scn$/i, '').slice(0, MAX_SCENE_NAME)
        : undefined,
    consoleId: consoleId as string | null | undefined,
  })
  return Response.json({ data: scene }, { status: 201 })
}

/** /api/mixing/scenes: snapshots and console backups, their diffs, restores and files. */
export async function answerMixingScenes(
  req: Request,
  url: URL,
  userId: number | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const one =
    /^\w+ \/api\/mixing\/scenes\/(\d+)(?:\/(diff|restore|file|undelete))?$/.exec(
      route,
    )
  if (one) {
    return answerScene(
      req,
      url,
      Number(one[1]),
      one[2],
      userId,
      checkPermission,
    )
  }
  switch (route) {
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
    case 'POST /api/mixing/scenes/import':
      return importFile(req)
    default:
      return null
  }
}
