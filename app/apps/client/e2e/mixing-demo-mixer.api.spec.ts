import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The demo mixer (an X32 simulated in the server, with a church's channels)
 * through /api/mixing: connect, read the strips, change the mix and read it back,
 * refuse what the console doesn't have, and disconnect.
 */

interface Strip {
  id: string
  name: string
  on: boolean
  level: number
}

async function state(request: APIRequestContext) {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return (await res.json()).data as {
    channels: Strip[]
    buses: Strip[]
    main: Strip
  }
}

const apply = (request: APIRequestContext, changes: unknown[]) =>
  request.post('/api/mixing/apply', { data: { changes } })

test.describe('Mixing: the demo mixer', () => {
  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('connects, reads its strips, applies a change and reads it back, refuses what the console lacks, and refuses changes once disconnected', async ({
    request,
  }) => {
    await test.step('connects and reads its strips', async () => {
      const res = await request.post('/api/mixing/connect', {
        data: { kind: 'practice' },
      })
      expect(res.status()).toBe(200)
      const status = (await res.json()).data
      expect(status.state).toBe('connected')
      expect(status.console).toMatchObject({
        kind: 'practice',
        host: 'demo',
        model: 'X32 (demo)',
      })

      const { channels, buses, main } = await state(request)
      expect(channels).toHaveLength(32)
      expect(buses).toHaveLength(16)
      expect(channels.slice(0, 16).map((strip) => strip.name)).toEqual([
        'Pastor',
        'Amvon',
        'Voce 1',
        'Voce 2',
        'Voce 3',
        'Voce 4',
        'Cor 1',
        'Cor 2',
        'Pian',
        'Orgă',
        'Chitară',
        'Bas',
        'Tobe',
        'Playback L',
        'Playback R',
        'Video',
      ])
      expect(buses[0]).toMatchObject({ id: 'bus/01', name: 'Monitor 1' })
      expect(main).toMatchObject({ id: 'main/st', kind: 'main' })
    })
    await test.step('applies a change, reports what it replaced, and reads it back', async () => {
      const before = (await state(request)).channels[12] as Strip
      const level = before.level === -20 ? -10 : -20
      const res = await apply(request, [
        { target: { kind: 'channel', number: 13 }, param: 'on', value: false },
        {
          target: { kind: 'channel', number: 13 },
          param: 'level',
          value: level,
        },
        {
          target: { kind: 'send', channel: 13, bus: 5 },
          param: 'level',
          value: -6,
        },
      ])
      expect(res.status()).toBe(200)
      const { applied, failed } = (await res.json()).data
      expect(failed).toBeNull()
      expect(applied).toHaveLength(3)
      expect(applied[0]).toMatchObject({ before: before.on, after: false })
      expect(applied[1].before).toBeCloseTo(before.level, 0)
      expect(applied[1].after).toBeCloseTo(level, 0)

      const after = (await state(request)).channels[12] as Strip
      expect(after.on).toBe(false)
      expect(after.level).toBeCloseTo(level, 0)

      // Undo: write back what the console had.
      const undo = await apply(request, [
        {
          target: { kind: 'channel', number: 13 },
          param: 'on',
          value: before.on,
        },
        {
          target: { kind: 'channel', number: 13 },
          param: 'level',
          value: before.level,
        },
      ])
      expect(undo.status()).toBe(200)
      expect((await state(request)).channels[12]?.on).toBe(before.on)
    })
    await test.step('refuses what the console does not have, writing nothing', async () => {
      const before = (await state(request)).channels[0] as Strip
      const res = await apply(request, [
        {
          target: { kind: 'channel', number: 1 },
          param: 'on',
          value: !before.on,
        },
        { target: { kind: 'channel', number: 33 }, param: 'on', value: false },
      ])
      expect(res.status()).toBe(400)
      expect((await res.json()).error).toContain('Channel 33')
      expect((await state(request)).channels[0]?.on).toBe(before.on)

      const outOfRange = await apply(request, [
        { target: { kind: 'main' }, param: 'level', value: 40 },
      ])
      expect(outOfRange.status()).toBe(400)
      const notTyped = await apply(request, [
        { address: '/ch/01/mix/on', value: 0 },
      ])
      expect(notTyped.status()).toBe(400)
    })
    await test.step('disconnects, then refuses changes', async () => {
      const res = await request.post('/api/mixing/disconnect')
      expect((await res.json()).data).toMatchObject({
        state: 'disconnected',
        console: null,
      })
      expect((await request.get('/api/mixing/state')).status()).toBe(409)
      const refused = await apply(request, [
        { target: { kind: 'channel', number: 1 }, param: 'on', value: true },
      ])
      expect(refused.status()).toBe(409)
    })
  })
})
