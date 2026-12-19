import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX (CH-295) never changes a running recording (CH-292) under it: on the
 * practice mixer (an X32), with an insert on channel 1 and a recording taking
 * the USB sends, the insert's latency ping (it would loop the card block the
 * recording takes) is refused, naming the recording (409 `data.text`); a new
 * send slot finds no card block free; removing the insert puts only the
 * channels' inputs back. The recording's sends never change. Once it stops,
 * the ping goes through again.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface Refusal {
  error: string
  data: { text: { key: string; params?: Record<string, unknown> } }
}

async function call(
  request: APIRequestContext,
  name: string,
  data: object = {},
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  return { status: res.status(), body: await res.json() }
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const { status, body } = await call(request, name, data)
  expect(status, `${name}: ${JSON.stringify(body)}`).toBe(200)
  return body.data as T
}

async function refused(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<Refusal> {
  const { status, body } = await call(request, name, data)
  expect(status, `${name}: ${JSON.stringify(body)}`).toBe(409)
  return body as Refusal
}

async function cardRouting(request: APIRequestContext): Promise<unknown[]> {
  const read = await tool<{ value: unknown }[]>(request, 'osc_get_parameter', {
    address: [1, 2, 3, 4].map(
      (n) => `/config/routing/CARD/${8 * n - 7}-${8 * n}`,
    ),
  })
  return read.map((r) => r.value)
}

async function removeAll(request: APIRequestContext): Promise<void> {
  const status = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
  )
  for (const slot of status.slots)
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
}

test.describe('Mixing: Host FX leaves a running recording alone', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/tools/recording_stop')
    await removeAll(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/recording_stop')
    await removeAll(request)
    await request.post('/api/mixing/disconnect')
  })

  test("a ping that would rewrite the recording's sends waits for it; nothing Host FX does changes them", async ({
    request,
  }) => {
    await tool(request, 'host_fx_routing_apply', {
      kind: 'insert',
      channel: 1,
      name: 'Vox Comp',
    })
    const name = `Host FX guard ${Date.now()}`
    const started = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name, routing: 'apply' },
    )
    expect(started.status).toBe('recording')
    const recordingId = started.recording.id
    try {
      const routing = await cardRouting(request)

      const refusedPing = await refused(request, 'host_fx_ping_routing', {
        slotId: 'vox-comp',
        action: 'run',
      })
      expect(refusedPing.data.text.key).toBe('busy.recordingHolds')
      expect(refusedPing.data.text.params?.list).toBe(
        '/config/routing/CARD/1-8',
      )
      expect(refusedPing.error).toContain(name)

      // Removing the insert puts channels 1-8's inputs back (`/config/routing/IN/1-8`): the recording takes the
      // USB sends, so that goes through and its sends stay as it set them.
      const removed = await tool<{ complete: boolean }>(
        request,
        'host_fx_routing_remove',
        { slotId: 'vox-comp' },
      )
      expect(removed.complete).toBe(true)
      expect(await cardRouting(request)).toEqual(routing)

      // A new slot can't take a card block the recording holds: refused before anything is written.
      const send = await call(request, 'host_fx_routing_apply', {
        kind: 'send',
        bus: 5,
        returnTo: 31,
        stereo: true,
        name: 'Vocal Plate',
      })
      expect(send.status).toBe(400)
      expect(send.body.data.text.key).toBe('refused.noCardBlock')
      expect(await cardRouting(request)).toEqual(routing)

      await tool(request, 'recording_stop')
      // Once it stops, the ping goes through again.
      await tool(request, 'host_fx_routing_apply', {
        kind: 'insert',
        channel: 1,
        name: 'Vox Comp',
      })
      const ping = await tool<{ latency: { ms: number } }>(
        request,
        'host_fx_ping_routing',
        { slotId: 'vox-comp', action: 'run' },
      )
      expect(ping.latency.ms).toBeGreaterThan(0)
    } finally {
      await request.post('/api/mixing/tools/recording_stop')
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
  })
})
