import { callerOf } from './mixingCaller'
import { errorStatus } from './mixingErrorStatus'
import type { CheckPermission } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { mixingErrorBody } from '../service/mixing/console/mixingErrorBody'
import {
  MixingInputError,
  MixingTooLargeError,
} from '../service/mixing/console/mixingErrors'
import { installPlugin } from '../service/mixing/hostfx/plugins/install/installPlugin'
import { requireAdmin } from '../service/mixing/hostfx/settings/requireAdmin'
import { mixingLogger } from '../service/mixing/logger'
import { text } from '../service/mixing/planText/planText'

type HandleCors = (req: Request, res: Response) => Response

export const PLUGIN_INSTALL_PATH = '/api/mixing/hostfx/plugins/install'
/** The largest plug-in file taken: just under the server's request limit. */
export const PLUGIN_UPLOAD_MAX_BYTES = 1024 * 1024 * 1024

async function install(
  req: Request,
  url: URL,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response> {
  const refused = checkPermission('mixing.setup')
  if (refused) return refused
  requireAdmin(
    callerOf(req, context, false),
    "install plug-ins (they are other companies' code)",
  )
  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > PLUGIN_UPLOAD_MAX_BYTES) {
    throw new MixingTooLargeError('A plug-in file is at most 1 GB.')
  }
  const name = url.searchParams.get('name') ?? ''
  const body = Buffer.from(await req.arrayBuffer())
  if (body.length === 0) {
    throw new MixingInputError(
      `"${name}" is empty.`,
      text('refused.pluginFile', { name }),
    )
  }
  if (body.length > PLUGIN_UPLOAD_MAX_BYTES) {
    throw new MixingTooLargeError('A plug-in file is at most 1 GB.')
  }
  const result = await installPlugin(name, body)
  mixingLogger.info('Host FX: plug-ins installed', {
    file: name,
    installed: result.installed.map((b) => b.path),
  })
  return Response.json({ data: result })
}

/**
 * Installing a plug-in from the app: `POST /api/mixing/hostfx/plugins/install?name=<file name>`
 * with the file as the raw body (a .vst3 or .clap, or a .zip of them). An
 * administrator's, with `mixing.setup`, once installed plug-ins are allowed.
 */
export async function handleMixingHostFxPluginRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  if (url.pathname !== PLUGIN_INSTALL_PATH || req.method !== 'POST') return null
  try {
    return handleCors(req, await install(req, url, checkPermission, context))
  } catch (error) {
    const status = errorStatus(error)
    if (status >= 500) {
      mixingLogger.error('Installing a plug-in failed', {
        error: String(error),
      })
    }
    return handleCors(req, Response.json(mixingErrorBody(error), { status }))
  }
}
