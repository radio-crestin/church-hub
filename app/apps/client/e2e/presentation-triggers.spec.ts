import { type APIRequestContext, expect, test } from '@playwright/test'

import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'

/**
 * Presentations started and stopped by what happens in OBS (T-182): a scene
 * being selected (in OBS or Church Hub), the livestream or the recording
 * starting or stopping. The server's runner acts on them with no page open.
 *
 * Scene switches need no OBS (Church Hub's own switch fires the same event);
 * the livestream and recording come from a fake OBS speaking obs-websocket v5.
 */

type Request = APIRequestContext

interface Trigger {
  event: string
  sceneName?: string | null
}

async function createPresentation(
  request: Request,
  automation: { startTrigger?: Trigger | null; stopTrigger?: Trigger | null },
): Promise<number> {
  const res = await request.post('/api/schedules', {
    data: { title: `E2E Triggers ${Date.now()}`, automation },
  })
  expect(res.ok()).toBeTruthy()
  const id: number = (await res.json()).data.id
  for (const text of ['Bun venit!', 'Slujba începe']) {
    const item = await request.post(`/api/schedules/${id}/items`, {
      data: { slideType: 'announcement', slideContent: `<p>${text}</p>` },
    })
    expect(item.ok()).toBeTruthy()
  }
  return id
}

/** The presentation on the projector now, or null. */
async function livePresentation(request: Request): Promise<number | null> {
  const res = await request.get('/api/presentation/state')
  const data = (await res.json()).data?.temporaryContent?.data
  return data?.scheduleId ?? null
}

async function createScene(request: Request, sceneName: string) {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data as { id: number }
}

async function selectScene(request: Request, sceneName: string) {
  const res = await request.post(
    `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`,
  )
  expect(res.ok()).toBeTruthy()
}

test.describe('Presentation triggers', () => {
  const presentations: number[] = []
  const scenes: number[] = []

  test.afterEach(async ({ request }) => {
    await request.post('/api/schedules/automation/stop')
    await request.post('/api/presentation/clear-temporary')
    for (const id of presentations.splice(0)) {
      await request.delete(`/api/schedules/${id}`)
    }
    for (const id of scenes.splice(0)) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
  })

  test('a scene starts the presentation and another scene stops it; a scene trigger without a scene is refused', async ({
    request,
  }) => {
    await test.step('a scene starts the presentation and another scene stops it', async () => {
      const stamp = Date.now()
      const welcome = `E2E Welcome ${stamp}`
      const sermon = `E2E Sermon ${stamp}`
      scenes.push(
        (await createScene(request, welcome)).id,
        (await createScene(request, sermon)).id,
      )
      const id = await createPresentation(request, {
        startTrigger: { event: 'scene_selected', sceneName: welcome },
        stopTrigger: { event: 'scene_selected', sceneName: sermon },
      })
      presentations.push(id)

      await selectScene(request, sermon)
      expect(await livePresentation(request)).toBeNull()

      await selectScene(request, welcome)
      await expect.poll(() => livePresentation(request)).toBe(id)

      await selectScene(request, sermon)
      await expect.poll(() => livePresentation(request)).toBeNull()
    })
    await test.step('a scene trigger without a scene is refused', async () => {
      const res = await request.post('/api/schedules', {
        data: {
          title: `E2E Triggers ${Date.now()}`,
          automation: { startTrigger: { event: 'scene_selected' } },
        },
      })
      expect(res.ok()).toBeFalsy()
    })
  })

  test.describe('with OBS', () => {
    let obs: MockObs | undefined
    let savedConfig: { host: string; port: number } | undefined

    test.afterEach(async ({ request }) => {
      await request.post('/api/livestream/obs/disconnect')
      await obs?.close()
      if (savedConfig) {
        await request.put('/api/livestream/obs/config', {
          data: { host: savedConfig.host, port: savedConfig.port },
        })
      }
    })

    async function obsStatus(request: Request) {
      const res = await request.get('/api/livestream/obs/status')
      return (await res.json()).data as {
        connected: boolean
        isStreaming: boolean
        isRecording: boolean
      }
    }

    /** Points Church Hub at a mock OBS and connects, OBS's state read. */
    async function connectObs(
      request: Request,
      options: { streaming?: boolean } = {},
    ): Promise<MockObs> {
      obs = await startMockObs(options)
      savedConfig = (
        await (await request.get('/api/livestream/obs/config')).json()
      ).data
      const config = await request.put('/api/livestream/obs/config', {
        data: { host: '127.0.0.1', port: obs.port, password: '' },
      })
      expect(config.ok()).toBeTruthy()
      const res = await request.post('/api/livestream/obs/connect')
      expect(res.ok()).toBeTruthy()
      await expect
        .poll(async () => {
          const status = await obsStatus(request)
          return status.connected && status.isStreaming
        })
        .toBe(!!options.streaming)
      return obs
    }

    test('the livestream starting starts it, and ending stops it', async ({
      request,
    }) => {
      const id = await createPresentation(request, {
        startTrigger: { event: 'stream_started' },
        stopTrigger: { event: 'stream_stopped' },
      })
      presentations.push(id)
      const obs = await connectObs(request)

      obs.setStreaming(true)
      await expect.poll(() => livePresentation(request)).toBe(id)

      obs.setStreaming(false)
      await expect.poll(() => livePresentation(request)).toBeNull()
    })
  })
})
