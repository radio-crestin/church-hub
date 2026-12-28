import { optionalName, readBody } from './mixing-request'
import { MixingInputError } from '../service/mixing'
import type { ToolCaller } from '../service/mixing/mcp/types'
import { writerOf } from '../service/mixing/mcp/writerOf'
import { applyConfiguration } from '../service/mixing/mixers/configurations/applyConfiguration'
import {
  deleteConfiguration,
  renameConfiguration,
} from '../service/mixing/mixers/configurations/editConfiguration'
import { saveConfiguration } from '../service/mixing/mixers/configurations/saveConfiguration'
import { listMixers } from '../service/mixing/mixers/listMixers'
import type { MixerRef } from '../service/mixing/mixers/types'
import { isVirtualMixer } from '../service/mixing/mixers/virtual/isVirtualMixer'
import { mixerWriter } from '../service/mixing/tools/mixers/mixerWriter'

/** `/api/mixing/mixers/<mixer>/configurations[/<id>[/save|/apply]]`: the mixer by its id. */
const CONFIGS =
  /^\/api\/mixing\/mixers\/([\w-]+)\/configurations(?:\/(\d+)(?:\/(save|apply))?)?$/

const mixerRef = (id: string): MixerRef => ({
  kind: isVirtualMixer(id) ? 'virtual' : 'console',
  id,
})

function requiredName(body: Record<string, unknown>): string {
  const name = optionalName(body)
  if (!name?.trim()) throw new MixingInputError('Give a `name`')
  return name
}

/** /api/mixing/mixers: the consoles and the virtual mixers, and their saved configurations (the mixer picker). */
export async function answerMixingMixers(
  req: Request,
  url: URL,
  caller: ToolCaller,
): Promise<Response | null> {
  if (url.pathname === '/api/mixing/mixers') {
    return req.method === 'GET' ? Response.json({ data: listMixers() }) : null
  }
  const match = CONFIGS.exec(url.pathname)
  if (!match?.[1]) return null
  const mixer = mixerRef(match[1])
  const configId = match[2] === undefined ? null : Number(match[2])
  const action = match[3]
  if (configId === null) {
    if (req.method !== 'POST') return null
    const saved = await saveConfiguration(
      mixer,
      {
        name: requiredName(await readBody(req)),
      },
      mixerWriter(caller),
    )
    return Response.json({ data: saved }, { status: 201 })
  }
  switch (`${req.method} ${action ?? ''}`) {
    case 'PUT ':
      return Response.json({
        data: renameConfiguration(
          mixer,
          configId,
          requiredName(await readBody(req)),
          mixerWriter(caller),
        ),
      })
    case 'DELETE ':
      await deleteConfiguration(mixer, configId, mixerWriter(caller))
      return Response.json({ data: { deleted: configId } })
    case 'POST save':
      return Response.json({
        data: await saveConfiguration(mixer, { configId }, mixerWriter(caller)),
      })
    case 'POST apply': {
      const body = await readBody(req)
      // 200 even when the console stopped answering midway (`failed`): what was written is in the group, and Undo takes it back.
      const result = await applyConfiguration(
        mixer,
        configId,
        { dryRun: body.dryRun === true },
        writerOf(caller, null),
      )
      return Response.json({ data: result })
    }
    default:
      return null
  }
}
