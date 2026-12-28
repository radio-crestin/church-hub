import { type APIRequestContext, expect } from '@playwright/test'

/**
 * Waits until a recording's sound is read. Until then a message over the lanes
 * comes and goes, and they move from under a mouse that rests on them.
 */
export async function soundIsRead(
  request: APIRequestContext,
  recordingId: string,
) {
  await expect
    .poll(async () => {
      const res = await request.post('/api/mixing/tools/recording_waveform', {
        data: { recordingId },
      })
      return (await res.json()).data?.reading
    })
    .toBe(false)
}
