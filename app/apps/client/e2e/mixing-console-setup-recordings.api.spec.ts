import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * A console setup (CH-291) waits for Recordings (CH-292): while a recording or
 * the playback runs on the console, Apply is refused before anything is
 * written (409, said in the person's language as `data.text`), and once it
 * stops and its routing is back the same setup applies and undoes.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refusedApply(request: APIRequestContext, setupId: string) {
  const res = await request.post('/api/mixing/tools/console_setup_apply', {
    data: { setupId },
  })
  expect(res.status(), await res.text()).toBe(409)
  return (await res.json()) as {
    error: string
    data: { text: { key: string; params?: Record<string, unknown> } }
  }
}

test.describe('Mixing: a console setup waits for Recordings', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/playback_stop')
    await request.post('/api/mixing/tools/recording_stop')
    await request.post('/api/mixing/disconnect')
  })

  test('Apply is refused while a recording or the playback runs, then goes through', async ({
    request,
  }) => {
    const name = `Setup guard ${Date.now()}`
    const started = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name, routing: 'apply' },
    )
    expect(started.status).toBe('recording')
    const recordingId = started.recording.id
    try {
      const { setupId } = await tool<{ setupId: string }>(
        request,
        'console_setup_plan',
        { reorder: false },
      )

      const whileRecording = await refusedApply(request, setupId)
      expect(whileRecording.error).toContain('is recording')
      expect(whileRecording.data.text).toEqual({
        key: 'busy.recording',
        params: { name },
      })

      await tool(request, 'recording_stop')
      await tool(request, 'playback_start', {
        recordingId,
        only: [1, 2],
      })
      const whilePlaying = await refusedApply(request, setupId)
      expect(whilePlaying.data.text.key).toBe('busy.playback')

      await tool(request, 'playback_stop')
      // Its routing is back: nothing pending on this console.
      const { consoleId } = await tool<{ consoleId: string }>(
        request,
        'usb_routing_get',
      )
      const { pending } = await tool<{ pending: { consoleId: string }[] }>(
        request,
        'usb_routing_pending',
      )
      expect(pending.filter((p) => p.consoleId === consoleId)).toEqual([])
      const applied = await tool<{ status: string; complete: boolean }>(
        request,
        'console_setup_apply',
        { setupId },
      )
      expect(applied).toMatchObject({ status: 'applied', complete: true })
      const undone = await tool<{ status: string }>(
        request,
        'console_setup_undo',
        { setupId },
      )
      expect(undone.status).toBe('undone')
    } finally {
      await request.post('/api/mixing/tools/playback_stop')
      await request.post('/api/mixing/tools/recording_stop')
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
  })
})
