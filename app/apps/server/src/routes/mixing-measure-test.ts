import { z } from 'zod'

import { MIXING_TEST_HOOKS } from './mixing-changes'
import { MixingInputError } from '../service/mixing'
import { restoreMeasurementRouting } from '../service/mixing/measure/routing/restoreMeasurementRouting'
import { startMeasurementRouting } from '../service/mixing/measure/routing/startMeasurementRouting'

const startBody = z.object({
  roomId: z.string().optional(),
  speakerId: z.string(),
  stimulusChannel: z.number().int(),
  kind: z.enum(['sweep', 'verification']).default('sweep'),
  micChannel: z.number().int().optional(),
  muteOtherSources: z.boolean().optional(),
  source: z.enum(['operator', 'ai']).default('operator'),
})

const restoreBody = z.object({
  groupId: z.string(),
  force: z.boolean().default(false),
})

async function parse<T extends z.ZodType>(req: Request, schema: T) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new MixingInputError(parsed.error.message)
  return parsed.data as z.infer<T>
}

/**
 * Test servers only (CHURCH_HUB_TEST_MIXING_HOOKS): a measurement's routing
 * started and put back, as measure_speakers will around each sweep.
 */
export async function answerMixingMeasureTest(
  req: Request,
  url: URL,
  userId: number | null,
): Promise<Response | null> {
  if (!MIXING_TEST_HOOKS) return null
  switch (`${req.method} ${url.pathname}`) {
    case 'POST /api/mixing/test/measure-routing': {
      const { source, ...input } = await parse(req, startBody)
      const writer =
        source === 'ai'
          ? { source, reason: null, userId, agent: 'E2E agent' }
          : { source, reason: null, userId }
      return Response.json({
        data: await startMeasurementRouting(input, writer),
      })
    }
    case 'POST /api/mixing/test/measure-routing/restore': {
      const { groupId, force } = await parse(req, restoreBody)
      return Response.json({
        data: await restoreMeasurementRouting(groupId, {
          force,
          userId,
          agent: null,
        }),
      })
    }
    default:
      return null
  }
}
