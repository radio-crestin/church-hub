import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { signedInUser } from './helpers/signed-in-user'

/**
 * Rooms for real (CH-294): the first room is "main", more can be added, each
 * saved console mixes in its own, and the room tools (AI Mixing's
 * room-tools) keep each room's shape, speakers, measurement-mic positions,
 * pictures and measurements.
 */

const PICTURE = fileURLToPath(
  new URL('./fixtures/background-still.jpg', import.meta.url),
)

interface RoomSummary {
  id: string
  name: string
  active: boolean
  counts: { speakers: number; micPositions: number; pictures: number }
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
  name: string,
  input: object,
): Promise<string> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), name).toBe(400)
  return (await res.json()).error as string
}

const rooms = (request: APIRequestContext) =>
  tool<RoomSummary[]>(request, 'room_list')

const HALL = 'sala-mare'

/**
 * "Sală mare" made afresh, with a Main L speaker and a primary mix position:
 * each test that needs the hall starts from it, whatever ran before.
 */
async function freshHall(request: APIRequestContext) {
  if ((await rooms(request)).some((r) => r.id === HALL)) {
    await tool(request, 'room_delete', { roomId: HALL, confirm: true })
  }
  const hall = await tool<{ id: string }>(request, 'room_create', {
    name: 'Sală mare',
    dimensions: { length: 20, width: 12, height: 6 },
  })
  expect(hall.id).toBe(HALL)
  await tool(request, 'room_set_speaker', {
    roomId: HALL,
    name: 'Main L',
    position: { x: 1, y: 0.5, z: 3 },
  })
  await tool(request, 'room_set_mic_position', {
    roomId: HALL,
    name: 'Mix position',
    position: { x: 6, y: 14, z: 1.2 },
    primary: true,
  })
}

test.describe('Mixing: rooms', () => {
  test.describe.configure({ mode: 'serial' })

  test.afterAll(async ({ request }) => {
    for (const room of await rooms(request)) {
      if (room.id !== 'main') {
        await tool(request, 'room_delete', { roomId: room.id, confirm: true })
      }
    }
    await request.post('/api/mixing/disconnect')
  })

  test('the first room is "main", the active one, and the last room cannot be deleted', async ({
    request,
  }) => {
    const list = await rooms(request)
    expect(list[0]).toMatchObject({ id: 'main', active: true })
    if (list.length === 1) {
      expect(
        await refused(request, 'room_delete', {
          roomId: 'main',
          confirm: true,
        }),
      ).toContain('only room')
    }
    expect(await refused(request, 'room_get', { roomId: 'nowhere' })).toContain(
      '"main"',
    )
  })

  test('a room keeps its shape, speakers and mic positions, and warns about one outside it', async ({
    request,
  }) => {
    if ((await rooms(request)).some((r) => r.id === HALL)) {
      await tool(request, 'room_delete', { roomId: HALL, confirm: true })
    }
    const hall = await tool<{ id: string }>(request, 'room_create', {
      name: 'Sală mare',
      dimensions: { length: 20, width: 12, height: 6 },
      materials: 'plaster walls, wood floor',
    })
    expect(hall.id).toBe(HALL)

    const left = await tool<{ id: string; role: string }>(
      request,
      'room_set_speaker',
      {
        roomId: hall.id,
        name: 'Main L',
        role: 'main-left',
        position: { x: 1, y: 0.5, z: 3 },
        output: { kind: 'main-lr' },
      },
    )
    expect(left).toMatchObject({ id: 'main-l', role: 'main-left' })
    const right = await tool<{ sharedOutput?: string }>(
      request,
      'room_set_speaker',
      {
        roomId: hall.id,
        name: 'Main R',
        role: 'main-right',
        position: { x: 11, y: 0.5, z: 3 },
        output: { kind: 'main-lr' },
      },
    )
    expect(right.sharedOutput).toContain('Main L')

    const outside = await tool<{ positionWarnings?: string[] }>(
      request,
      'room_set_mic_position',
      {
        roomId: hall.id,
        name: 'Mix position',
        position: { x: 6, y: 25, z: 1.2 },
        primary: true,
      },
    )
    expect(outside.positionWarnings?.[0]).toContain('outside the room')
    const fixed = await tool<{ positionWarnings?: string[] }>(
      request,
      'room_set_mic_position',
      {
        roomId: hall.id,
        id: 'mix-position',
        position: { x: 6, y: 14, z: 1.2 },
      },
    )
    expect(fixed.positionWarnings).toBeUndefined()

    const room = await tool<{
      speakers: unknown[]
      micPositions: { id: string; primary?: boolean }[]
      dimensions: { length: number }
    }>(request, 'room_get', { roomId: hall.id })
    expect(room.speakers).toHaveLength(2)
    expect(room.micPositions).toEqual([
      expect.objectContaining({ id: 'mix-position', primary: true }),
    ])

    expect(
      await tool(request, 'room_remove_speaker', {
        roomId: hall.id,
        speakerId: 'main-r',
      }),
    ).toHaveLength(1)
  })

  test('a deleted room takes its stage along: a new room by the same name starts with none', async ({
    request,
  }) => {
    await freshHall(request)
    await tool(request, 'room_set_mic', {
      roomId: HALL,
      name: 'Amvon',
      micType: 'dynamic',
    })
    const before = await tool<{ mics: { name: string }[] }>(
      request,
      'stage_get',
      { roomId: HALL },
    )
    expect(before.mics.map((m) => m.name)).toEqual(['Amvon'])

    await freshHall(request)
    const after = await tool<{ mics: unknown[] }>(request, 'stage_get', {
      roomId: HALL,
    })
    expect(after.mics).toEqual([])
  })

  test('a 3D model with a sloped ceiling sets the dimensions; a broken one is refused with every problem', async ({
    request,
  }) => {
    await freshHall(request)
    const floor = [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
      { x: 12, y: 20 },
      { x: 0, y: 20 },
    ]
    const model = await tool<{
      stats: { volumeM3: number; maxHeightM: number }
      surfaces: { kind: string }[]
      dimensions: { height: number }
    }>(request, 'room_set_geometry', {
      roomId: HALL,
      floor,
      ceiling: [
        {
          id: 'low',
          name: 'under the balcony',
          outline: [
            { x: 0, y: 14, z: 3 },
            { x: 12, y: 14, z: 3 },
            { x: 12, y: 20, z: 3 },
            { x: 0, y: 20, z: 3 },
          ],
        },
        {
          id: 'nave',
          name: 'nave',
          outline: [
            { x: 0, y: 0, z: 8 },
            { x: 12, y: 0, z: 8 },
            { x: 12, y: 14, z: 6 },
            { x: 0, y: 14, z: 6 },
          ],
        },
      ],
      walls: [{ material: 'plaster' }],
    })
    expect(model.dimensions.height).toBe(8)
    expect(model.surfaces.some((s) => s.kind === 'step')).toBe(true)
    expect(model.stats.volumeM3).toBeCloseTo(12 * 14 * 7 + 12 * 6 * 3, 0)

    const error = await refused(request, 'room_set_geometry', {
      roomId: HALL,
      floor,
      ceiling: [
        {
          id: 'warped',
          name: 'warped',
          outline: [
            { x: 0, y: 0, z: 6 },
            { x: 12, y: 0, z: 6 },
            { x: 12, y: 10, z: 9 },
            { x: 0, y: 10, z: 6 },
          ],
        },
      ],
    })
    expect(error).toContain('is not flat')

    expect(
      await refused(request, 'room_update', {
        roomId: HALL,
        dimensions: { length: 1, width: 1, height: 1 },
      }),
    ).toContain('3D model')
  })

  test('the model and views of the room come back as pictures an agent can look at', async ({
    request,
  }) => {
    await freshHall(request)
    const png = async (name: string, input: object) => {
      const res = await request.post(`/api/mixing/tools/${name}`, {
        data: input,
      })
      expect(res.status(), name).toBe(200)
      expect(res.headers()['content-type']).toBe('image/png')
      const body = await res.body()
      expect([...body.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
      // Something is drawn: a blank picture compresses to a few hundred bytes.
      expect(body.length).toBeGreaterThan(10_000)
      return { width: body.readUInt32BE(16), height: body.readUInt32BE(20) }
    }

    expect(
      await png('room_render_geometry', {
        roomId: HALL,
        markers: [
          { label: 'first reflection', position: { x: 0, y: 6, z: 2 } },
        ],
      }),
    ).toEqual({ width: 1640, height: 1240 })
    expect(await png('room_screenshot', { roomId: HALL })).toEqual({
      width: 1280,
      height: 800,
    })
    expect(
      await png('room_screenshot', {
        roomId: HALL,
        view: 'mix-position',
        highlight: 'main-l',
        width: 640,
        height: 400,
      }),
    ).toEqual({ width: 640, height: 400 })
    expect(
      await refused(request, 'room_screenshot', {
        roomId: HALL,
        highlight: 'nowhere',
      }),
    ).toContain('Nothing in this room has the id "nowhere"')
  })

  test('a picture is uploaded, shown downscaled, captioned and removed; only an administrator or a local agent attaches by path', async ({
    request,
    baseURL,
  }) => {
    await freshHall(request)
    const data = readFileSync(PICTURE).toString('base64')
    const picture = await tool<{ id: string; caption: string }>(
      request,
      'room_attach_picture',
      {
        roomId: HALL,
        fileName: 'Stage from the desk.jpg',
        dataBase64: data,
        caption: 'the stage',
      },
    )
    expect(picture).toMatchObject({
      id: 'stage-from-the-desk',
      caption: 'the stage',
    })

    const image = await request.post('/api/mixing/tools/room_read_image', {
      data: { roomId: HALL, pictureId: picture.id, maxSize: 64 },
    })
    expect(image.status(), await image.text()).toBe(200)
    expect(image.headers()['content-type']).toBe('image/jpeg')
    const jpeg = await image.body()
    expect([...jpeg.subarray(0, 2)]).toEqual([0xff, 0xd8])
    expect(jpeg.length).toBeLessThan(readFileSync(PICTURE).length)

    // The super admin may copy a file of this computer; a file that isn't a picture is refused unread.
    const byPath = await tool<{ id: string }>(request, 'room_attach_picture', {
      roomId: HALL,
      path: PICTURE,
    })
    await tool(request, 'room_remove_picture', {
      roomId: HALL,
      pictureId: byPath.id,
    })
    expect(
      await refused(request, 'room_attach_picture', {
        roomId: HALL,
        path: fileURLToPath(import.meta.url),
      }),
    ).toContain('Not a picture')
    // Anyone else with setup rights (on the church network) uploads instead.
    const token = await signedInUser(request, baseURL as string, [
      'mixing.view',
      'mixing.setup',
    ])
    const setup = await rawRequest(
      baseURL as string,
      '/api/mixing/tools/room_attach_picture',
      {
        method: 'POST',
        headers: {
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ roomId: HALL, path: PICTURE }),
      },
    )
    expect(setup.status, setup.body).toBe(403)
    expect(setup.body).toContain('Only an administrator or an agent')
    expect(
      await refused(request, 'room_attach_picture', {
        roomId: HALL,
        fileName: 'notes.txt',
        dataBase64: 'aGVsbG8=',
      }),
    ).toContain('Not a picture')

    await tool(request, 'room_update_picture', {
      roomId: HALL,
      pictureId: picture.id,
      caption: '',
    })
    expect(
      await tool(request, 'room_remove_picture', {
        roomId: HALL,
        pictureId: picture.id,
      }),
    ).toEqual([])
  })

  test('a measurement joins the room history', async ({ request }) => {
    await freshHall(request)
    const link = await tool<{ id: string; kind: string }>(
      request,
      'room_link_measurement',
      {
        roomId: HALL,
        title: 'Main L sweep',
        kind: 'sweep',
        date: '2026-12-18T10:00:00.000Z',
      },
    )
    expect(link).toMatchObject({ id: '2026-12-18-main-l-sweep', kind: 'sweep' })
  })

  test('each console mixes in its own room, and the memory and workspace follow it', async ({
    request,
  }) => {
    await freshHall(request)
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
    expect((await rooms(request)).find((r) => r.active)?.id).toBe('main')

    await tool(request, 'room_update', { roomId: HALL, active: true })
    expect((await rooms(request)).find((r) => r.active)?.id).toBe(HALL)
    const memory = await tool<{ roomId: string; markdown?: string }>(
      request,
      'room_memory_get',
    )
    expect(memory.roomId).toBe(HALL)

    await tool(request, 'room_delete', { roomId: HALL, confirm: true })
    expect((await rooms(request)).find((r) => r.active)?.id).toBe('main')
  })

  test('view rights read rooms but change none', async () => {
    const viewer = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      expect((await rooms(viewer))[0]?.id).toBe('main')
      const res = await viewer.post('/api/mixing/tools/room_create', {
        data: { name: 'Nope' },
      })
      expect(res.status()).toBe(403)
    } finally {
      await viewer.dispose()
    }
  })
})
