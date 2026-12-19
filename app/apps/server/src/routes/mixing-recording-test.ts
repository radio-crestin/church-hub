import { z } from 'zod'

import { MIXING_TEST_HOOKS } from './mixing-changes'
import { MixingInputError } from '../service/mixing'
import { audioRequest } from '../service/mixing/audio/audioSidecarClient'
import { runningRecordingId } from '../service/mixing/recordings/recorder/runningRecordingId'

const stallBody = z.object({
  recordingId: z.string().optional(),
  drainMs: z.number().int().min(0).max(60_000).default(0),
  syncMs: z.number().int().min(0).max(60_000).default(0),
})

/**
 * Test servers only (CHURCH_HUB_TEST_MIXING_HOOKS): the running recording's writer stalls once it is stopped, as a
 * disk that doesn't answer: before its last frames (`drainMs`, a stop that can't answer) or before the disk sync
 * (`syncMs`). The audio process honours it only on a test server too.
 */
export async function answerMixingRecordingTest(
  req: Request,
  url: URL,
): Promise<Response | null> {
  if (!MIXING_TEST_HOOKS) return null
  if (
    `${req.method} ${url.pathname}` !== 'POST /api/mixing/test/recording-stall'
  )
    return null
  const parsed = stallBody.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new MixingInputError(parsed.error.message)
  const { recordingId, drainMs, syncMs } = parsed.data
  const id = runningRecordingId(recordingId)
  await audioRequest('record.testStall', { id, drainMs, syncMs })
  return Response.json({ data: { recordingId: id, drainMs, syncMs } })
}
