import { WING_PORT, X32_PORT, XAIR_PORT } from '@church-hub/mixer-osc'

import {
  type ConsoleAddress,
  type ConsoleKind,
  MixingInputError,
} from '../service/mixing'
import type { ToolCaller } from '../service/mixing/mcp/types'
import { trackConsoles } from '../service/mixing/mixers/changes/trackConsoles'
import {
  addConsole,
  connectMixer,
  listConsoles,
  removeConsole,
  updateConsole,
} from '../service/mixing/tools'
import { mixerWriter } from '../service/mixing/tools/mixers/mixerWriter'

const KINDS: ConsoleKind[] = ['x32', 'xair', 'wing', 'practice']
const PRACTICE_HOST = /^practice(-\d+)?$/
const DEFAULT_PORTS: Record<ConsoleKind, number> = {
  x32: X32_PORT,
  xair: XAIR_PORT,
  wing: WING_PORT,
  practice: 0,
}

/** A console's address from a request; throws MixingInputError on anything else. */
export function parseConsoleAddress(body: unknown): ConsoleAddress {
  const raw = (body ?? {}) as Record<string, unknown>
  const kind = raw.kind as ConsoleKind
  if (!KINDS.includes(kind)) {
    throw new MixingInputError('`kind` must be x32, xair, wing or practice')
  }
  if (kind === 'practice') {
    // Each practice console keeps its own scene: `practice`, `practice-2`, ...
    const host =
      typeof raw.host === 'string' && PRACTICE_HOST.test(raw.host)
        ? raw.host
        : 'practice'
    return { kind, host, port: 0 }
  }
  const host = typeof raw.host === 'string' ? raw.host.trim() : ''
  if (!host) throw new MixingInputError('`host` is the mixer’s IP address')
  const port = raw.port === undefined ? DEFAULT_PORTS[kind] : Number(raw.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new MixingInputError('`port` must be a UDP port (1-65535)')
  }
  return { kind, host, port }
}

const nameOf = (body: unknown) => {
  const name = (body as { name?: unknown } | null)?.name
  return typeof name === 'string' ? name : undefined
}

const CONSOLE = /^\/api\/mixing\/consoles\/([\w-]+)(\/connect)?$/

/** /api/mixing/consoles: the consoles this computer knows (Settings › Mixing › Devices); one is connected at a time. */
export async function answerMixingConsoles(
  req: Request,
  url: URL,
  body: () => Promise<unknown>,
  caller: ToolCaller,
): Promise<Response | null> {
  const writer = mixerWriter(caller)
  if (url.pathname === '/api/mixing/consoles') {
    if (req.method === 'GET') return Response.json({ data: listConsoles() })
    if (req.method === 'POST') {
      const input = await body()
      const added = { ...parseConsoleAddress(input), name: nameOf(input) }
      const saved = await trackConsoles(writer, () => addConsole(added))
      return Response.json({ data: saved }, { status: 201 })
    }
    return null
  }
  const match = CONSOLE.exec(url.pathname)
  const id = match?.[1]
  if (!id) return null
  if (match[2] === '/connect' && req.method === 'POST') {
    return Response.json({ data: await connectMixer({ id }) })
  }
  if (match[2]) return null
  if (req.method === 'PUT') {
    const input = await body()
    const soloLoop = (input as { soloLoop?: unknown } | null)?.soloLoop
    const edit = {
      ...parseConsoleAddress(input),
      name: nameOf(input),
      ...(soloLoop !== undefined && { soloLoop }),
    }
    const saved = await trackConsoles(writer, () => updateConsole(id, edit))
    return Response.json({ data: saved })
  }
  if (req.method === 'DELETE') {
    await trackConsoles(writer, () => removeConsole(id))
    return Response.json({ data: { removed: true } })
  }
  return null
}
