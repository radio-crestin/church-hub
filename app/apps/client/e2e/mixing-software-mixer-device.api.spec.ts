import { type APIRequestContext, expect, test } from '@playwright/test'

import { tryTool as call, runTool as tool } from './helpers/mixing-tool'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * A virtual mixer as a device (CH-339, AI Mixing's software mixer): listed
 * with the console its USB inputs come from, the room it mixes for (its
 * console's, or one of its own) and device memory of its own; it follows the
 * chosen console only while that is its console. The ready-made one is there
 * from the start and can be renamed like the others. Through the tools' REST
 * twins on the practice mixer; making more: mixing-virtual-mixers.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface SoftwareMixer {
  id: string
  kind: string
  name: string
  sourceDeviceId: string | null
  sourceName: string | null
  roomId: string
  following: boolean
}

interface DeviceList {
  consoles: { id: string; kind: string; active: boolean; roomId?: string }[]
  softwareMixers: SoftwareMixer[]
}

const readyMade = async (request: APIRequestContext) =>
  (await tool<DeviceList>(request, 'device_list')).softwareMixers.find(
    (mixer) => mixer.id === 'virtual',
  )

const ROOM = 'E2E Stream room'

test.describe('Mixing: a virtual mixer as a device', () => {
  let practiceId = ''
  let otherId = ''
  let roomId = ''
  let name = ''

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    const list = await tool<DeviceList>(request, 'device_list')
    practiceId = list.consoles.find((c) => c.active)?.id ?? ''
    expect(practiceId).not.toBe('')
    name = (await readyMade(request))?.name ?? ''
  })

  test.afterAll(async ({ request }) => {
    await call(request, 'device_update', {
      deviceId: 'virtual',
      name,
      sourceDeviceId: null,
      roomId: null,
    })
    if (otherId) await call(request, 'device_remove', { deviceId: otherId })
    if (roomId) await call(request, 'room_delete', { roomId })
  })

  test('it is listed with the chosen console, its room and memory of its own', async ({
    request,
  }) => {
    const listed = await readyMade(request)
    expect(listed).toMatchObject({
      id: 'virtual',
      kind: 'software',
      name: 'Virtual mixer',
      sourceDeviceId: null,
      following: true,
    })
    // It shares its console's room.
    const { id: consoleRoom } = await tool<{ id: string }>(request, 'room_get')
    expect(listed?.roomId).toBe(consoleRoom)

    // Device memory of its own, apart from the console's.
    await tool(request, 'device_memory_add_observation', {
      deviceId: 'virtual',
      topic: 'stream',
      text: 'E2E: the stream needs 2 dB more of the preacher than the room',
    })
    const memory = await tool<{ deviceId: string; content: string }>(
      request,
      'device_memory_get',
      { deviceId: 'virtual' },
    )
    expect(memory.deviceId).toBe('virtual')
    expect(memory.content).toContain('E2E: the stream needs 2 dB more')
    expect(memory.content).toContain('Virtual mixer')
    const consoleMemory = await tool<{ content: string }>(
      request,
      'device_memory_get',
      { deviceId: practiceId },
    )
    expect(consoleMemory.content).not.toContain('E2E: the stream needs')
  })

  test('it can have a room of its own and follow another console', async ({
    request,
  }) => {
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: ROOM,
    })
    roomId = room.id
    const moved = await tool<SoftwareMixer>(request, 'device_update', {
      deviceId: 'virtual',
      roomId,
      name: 'Livestream',
    })
    expect(moved).toMatchObject({ roomId, name: 'Livestream' })

    // Another console as its source: it no longer follows the chosen one.
    const other = await tool<{ id: string; kind: string }>(
      request,
      'device_add',
      { deviceType: 'practice', name: 'E2E second desk' },
    )
    otherId = other.id
    expect(other.kind).toBe('practice')
    const elsewhere = await tool<SoftwareMixer>(request, 'device_update', {
      deviceId: 'virtual',
      sourceDeviceId: otherId,
    })
    expect(elsewhere).toMatchObject({
      sourceDeviceId: otherId,
      sourceName: 'E2E second desk',
      following: false,
      roomId,
    })
    // Following whichever is chosen (null): it follows the chosen console again.
    const any = await tool<SoftwareMixer>(request, 'device_update', {
      deviceId: 'virtual',
      sourceDeviceId: null,
      roomId: null,
    })
    expect(any).toMatchObject({ sourceDeviceId: null, following: true })
    expect(any.roomId).not.toBe(roomId)
  })

  test("a console's arguments and a virtual mixer's are kept apart, and one removed is gone until an undo", async ({
    request,
  }) => {
    const wrong = [
      ['device_update', { deviceId: 'virtual', ip: '10.0.0.9' }],
      ['device_update', { deviceId: 'virtual', soloLoop: null }],
      ['device_update', { deviceId: practiceId, sourceDeviceId: practiceId }],
      ['device_update', { deviceId: 'virtual', roomId: 'no-such-room' }],
      [
        'device_update',
        { deviceId: 'virtual', sourceDeviceId: 'no-such-console' },
      ],
    ] as const
    for (const [name, input] of wrong) {
      const res = await call(request, name, input)
      expect(res.status, `${name} ${JSON.stringify(input)}`).toBe(400)
    }

    const before = await readyMade(request)
    const { groupId } = await tool<{ groupId: string }>(
      request,
      'device_remove',
      { deviceId: 'virtual' },
    )
    expect(await readyMade(request)).toBeUndefined()
    const again = await call(request, 'device_update', {
      deviceId: 'virtual',
      name: 'x',
    })
    expect(again.status).toBe(400)

    const undone = await request.post(
      `/api/mixing/changes/groups/${groupId}/undo`,
    )
    expect(undone.status(), await undone.text()).toBe(200)
    expect(await readyMade(request)).toEqual(before)
  })
})
