import { expect, request as playwrightRequest, test } from '@playwright/test'

/**
 * The sound cards the audio process sees (CH-292): `osc_list_audio_devices`
 * spawns app/tauri/crates/church-hub-audio on first use and lists this
 * computer's cards, the built-in null device last, so every machine (CI,
 * a server with no sound card) has one to record from and play to.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface Device {
  id: string
  name: string
  host: string
  inputs: number
  outputs: number
  sampleRates: number[]
  defaultSampleRate: number | null
  notes: string[]
}

test.describe('Mixing: the sound cards the audio process lists', () => {
  test('lists this computer’s cards, the null device last', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/osc_list_audio_devices', {
      data: {},
    })
    expect(res.status(), await res.text()).toBe(200)
    const { devices } = (await res.json()).data as { devices: Device[] }
    expect(devices.at(-1)).toMatchObject({
      id: 'null',
      host: 'Null',
      inputs: 32,
      outputs: 32,
      defaultSampleRate: 48_000,
    })
    for (const device of devices) {
      expect(device.id, JSON.stringify(device)).toBeTruthy()
      expect(device.inputs + device.outputs).toBeGreaterThan(0)
    }
  })

  test('a refresh lists them again', async ({ request }) => {
    const res = await request.post('/api/mixing/tools/osc_list_audio_devices', {
      data: { refresh: true },
    })
    expect(res.status(), await res.text()).toBe(200)
    const { devices } = (await res.json()).data as { devices: Device[] }
    expect(devices.map((device) => device.id)).toContain('null')
  })

  test('view rights are enough to list them', async () => {
    // A new context inherits the config's storageState: the super admin's cookie.
    const viewer = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const res = await viewer.post(
        '/api/mixing/tools/osc_list_audio_devices',
        {
          data: {},
        },
      )
      expect(res.status(), await res.text()).toBe(200)
    } finally {
      await viewer.dispose()
    }
  })

  test('a wrong input is refused before the audio process sees it', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/osc_list_audio_devices', {
      data: { refresh: 'yes' },
    })
    expect(res.status()).toBe(400)
  })
})
