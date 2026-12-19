import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * room_screenshot's acoustic overlays (CH-339, AI Mixing's room_screenshot
 * overlay, speakerId, bassMap and band): a room with dimensions, a speaker
 * and a primary mic position, drawn with each overlay from the predicted
 * acoustics (room_acoustics_map). Each returns a PNG with the overlay drawn
 * (it differs from the plain view) and a text saying which overlay is drawn
 * and its legend. The text comes over MCP (the REST twin sends the image
 * alone). Needs the audio process (global-setup builds it).
 */

const SIZE = { width: 640, height: 400 }

interface OverlayFacts {
  kind: string
  title?: string
  legend?: string
  [key: string]: unknown
}

interface Shot {
  png: Buffer
  overlay: OverlayFacts
}

async function tool<T = unknown>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refused(
  request: APIRequestContext,
  input: object,
): Promise<string> {
  const res = await request.post('/api/mixing/tools/room_screenshot', {
    data: input,
  })
  expect(res.status(), await res.text()).toBe(400)
  return (await res.json()).error as string
}

/** A PNG of the asked size with something drawn (a blank picture compresses to a few hundred bytes). */
function expectPicture(png: Buffer) {
  expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
  expect(png.length).toBeGreaterThan(10_000)
  expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual(
    SIZE,
  )
}

/** room_screenshot over MCP (stateless JSON-RPC): the picture and its text's overlay facts. */
async function screenshot(
  request: APIRequestContext,
  args: object,
): Promise<Shot> {
  const res = await request.post('/api/mixing/mcp', {
    headers: { accept: 'application/json, text/event-stream' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'room_screenshot', arguments: { ...SIZE, ...args } },
    },
  })
  const body = await res.text()
  expect(res.status(), body).toBe(200)
  const data = body
    .split('\n')
    .find((line) => line.startsWith('data: '))
    ?.slice('data: '.length)
  const message = JSON.parse(data ?? body) as {
    result: {
      isError?: boolean
      content: { type: string; data?: string; text?: string }[]
    }
  }
  expect(message.result.isError, body.slice(0, 500)).toBeFalsy()
  const [image, text] = message.result.content
  expect(image?.type).toBe('image')
  const png = Buffer.from(image?.data ?? '', 'base64')
  expectPicture(png)
  const facts = JSON.parse(text?.text ?? '{}') as { overlay: OverlayFacts }
  return { png, overlay: facts.overlay }
}

test.describe.configure({ mode: 'serial', timeout: 180_000 })

test.describe('Mixing: room_screenshot draws the acoustic overlays', () => {
  let roomId = ''
  let speakerId = ''
  let plain: Buffer

  test.beforeAll(async ({ request }) => {
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Overlay spec hall',
      dimensions: { length: 8, width: 6, height: 3 },
    })
    roomId = room.id
    await tool(request, 'room_set_mic_position', {
      roomId,
      name: 'Desk',
      position: { x: 3, y: 5, z: 1.2 },
      primary: true,
    })
    const speaker = await tool<{ id: string }>(request, 'room_set_speaker', {
      roomId,
      name: 'Main L',
      role: 'main-left',
      position: { x: 1.5, y: 0.6, z: 2 },
    })
    speakerId = speaker.id
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'room_delete', { roomId, confirm: true })
  })

  test('without an overlay the text says none', async ({ request }) => {
    const shot = await screenshot(request, { roomId })
    expect(shot.overlay).toEqual({ kind: 'none' })
    plain = shot.png
  })

  test("reflections draw a speaker's early reflection paths, coloured by order", async ({
    request,
  }) => {
    const first = await screenshot(request, { roomId, overlay: 'reflections' })
    expect(first.overlay).toMatchObject({
      kind: 'reflections',
      speaker: 'Main L',
      speakerId,
      to: 'Desk',
    })
    expect(first.overlay.title).toBe('Early reflections: Main L to Desk')
    expect(first.overlay.legend).toContain('colour by order')
    const paths = first.overlay.paths as { order: number; levelDb: number }[]
    expect(paths.length).toBeGreaterThan(0)
    expect(paths.some((p) => p.order === 1)).toBe(true)
    expect(first.png.equals(plain)).toBe(false)

    const named = await screenshot(request, {
      roomId,
      overlay: 'reflections',
      speakerId,
    })
    expect(named.overlay.speakerId).toBe(speakerId)

    expect(
      await refused(request, {
        roomId,
        overlay: 'reflections',
        speakerId: 'nobody',
      }),
    ).toContain('No speaker "nobody"')
  })

  test('bass draws the predicted spread over the floor, or one mode’s pressure', async ({
    request,
  }) => {
    const spread = await screenshot(request, {
      roomId,
      overlay: 'bass',
      view: 'top',
    })
    expect(spread.overlay).toMatchObject({ kind: 'bass', map: 'spread' })
    expect(spread.overlay.title).toContain('Bass spread 25-120 Hz')
    expect(spread.overlay.legend).toContain('green 3 dB (smooth)')
    const [low, high] = spread.overlay.rangeDb as [number, number]
    expect(low).toBeLessThanOrEqual(high)

    const mode = await screenshot(request, {
      roomId,
      overlay: 'bass',
      bassMap: 0,
      view: 'top',
    })
    expect(mode.overlay).toMatchObject({ kind: 'bass', map: 'mode 0' })
    expect((mode.overlay.mode as { freqHz: number }).freqHz).toBeGreaterThan(0)
    expect(mode.overlay.legend).toContain('white 0 a node')
    expect(mode.png.equals(spread.png)).toBe(false)

    expect(
      await refused(request, { roomId, overlay: 'bass', bassMap: 999 }),
    ).toContain('bassMap: mode 999 is not mapped')
  })

  test('reverb tints the surfaces by their absorption at the asked band', async ({
    request,
  }) => {
    const shot = await screenshot(request, {
      roomId,
      overlay: 'reverb',
      band: 4,
    })
    expect(shot.overlay).toMatchObject({ kind: 'reverb', bandHz: 2000 })
    expect(shot.overlay.title).toBe('Absorption coefficient at 2000 Hz')
    expect(shot.overlay.legend).toContain('red 0.02 (reflective)')
    expect(shot.png.equals(plain)).toBe(false)

    expect(
      await refused(request, { roomId, overlay: 'reverb', band: 6 }),
    ).toContain('band')
  })

  test('the REST twin returns the overlaid picture', async ({ request }) => {
    const res = await request.post('/api/mixing/tools/room_screenshot', {
      data: { roomId, overlay: 'bass', ...SIZE },
    })
    expect(res.status(), await res.text()).toBe(200)
    expect(res.headers()['content-type']).toBe('image/png')
    expectPicture(await res.body())
  })
})
