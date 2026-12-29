import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { resetPracticeMixer } from './helpers/practice-mixer'
import { openRoomPart } from './helpers/room-parts'

/**
 * Mixing › Rooms (CH-294): the room list beside the open room, a new room
 * with its size, its plan with speakers and mic positions moved by drag and
 * by the arrow keys, their details saved as typed, pictures with captions,
 * and the room deleted again.
 */

const PICTURE = fileURLToPath(
  new URL('./fixtures/background-still.jpg', import.meta.url),
)

// WebGL drawn in software (SwiftShader), so the 3D view's canvas is there
// without a GPU; only here, since it puts every page's drawing on the CPU.
// Best effort: the tests ask the page, and expect the canvas or the no-WebGL
// notice.
test.use({
  launchOptions: {
    args: [
      `--host-resolver-rules=MAP church-hub-lan.test 127.0.0.1`,
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  },
})

/** Whether this browser gives the page WebGL 2, which three.js draws with. */
function hasWebGl2(page: Page): Promise<boolean> {
  return page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  )
}

interface Vec3 {
  x: number
  y: number
  z: number
}
interface Room {
  id: string
  speakers: {
    id: string
    name: string
    position: Vec3
    model?: string
    output?: object
  }[]
  micPositions: {
    id: string
    name: string
    position: Vec3
    primary?: boolean
  }[]
  pictures: { id: string; caption?: string }[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object,
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const getRoom = (request: APIRequestContext) =>
  tool<Room>(request, 'room_get', { roomId: 'youth-room' })

async function cleanUp(request: APIRequestContext) {
  const rooms = await tool<{ id: string }[]>(request, 'room_list', {})
  for (const room of rooms) {
    if (room.id !== 'main')
      await tool(request, 'room_delete', { roomId: room.id, confirm: true })
  }
}

test.describe('Mixing: the Rooms view', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await cleanUp(request)
  })

  test.afterAll(async ({ request }) => {
    await cleanUp(request)
  })

  test('a new room gets its plan, speakers and mic positions', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=rooms')
    await expect(page.getByTestId('room-list-main')).toBeVisible()

    await page.getByTestId('room-create').click()
    await page.getByTestId('room-form-name').fill('Youth room')
    await page.getByTestId('room-form-length').fill('8')
    await page.getByTestId('room-form-width').fill('6,5')
    await page.getByTestId('room-form-height').fill('3')
    await page
      .getByTestId('room-form')
      .getByRole('button', { name: 'Add room' })
      .click()

    await expect(page.getByTestId('room-title')).toHaveText('Youth room')
    await expect(page.getByTestId('room-list-youth-room')).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(page.getByTestId('room-plan')).toBeVisible()
    await expect(page.getByTestId('room-plan')).toContainText('6.5 m')

    // The 3D view loads on demand and draws the room's box, or, on a
    // computer whose browser gives no WebGL, says so in place.
    await openRoomPart(page, 'plan', 'view3d')
    if (await hasWebGl2(page)) {
      await expect(page.getByTestId('room-3d').locator('canvas')).toBeVisible()
    } else {
      await expect(page.getByTestId('room-3d-unavailable')).toBeVisible()
    }
    await openRoomPart(page, 'plan', 'floor')

    // A speaker: added at the front, selected, its model typed.
    await page.getByTestId('room-add-speaker').click()
    const speaker = page.getByTestId('room-plan-speaker-speaker-1')
    await expect(speaker).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('room-speaker-speaker-1-model').fill('QSC K12.2')
    await page.getByTestId('room-speaker-speaker-1-model').press('Enter')
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.model)
      .toBe('QSC K12.2')

    // Fed by Bus 3, picked from an X32's usual outputs (no console here: the saved one's usual outputs).
    await page
      .getByTestId('room-speaker-speaker-1-output')
      .selectOption({ label: 'Bus 3' })
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.output)
      .toMatchObject({ kind: 'bus', number: 3 })

    // Typed position, then nudged right by 10 cm and by 1 cm with Shift.
    await page.getByTestId('room-speaker-speaker-1-position-x').fill('1')
    await page.getByTestId('room-speaker-speaker-1-position-x').press('Enter')
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.position.x)
      .toBe(1)
    // The key once the plan draws the typed place, as a person presses it.
    await expect(speaker).toHaveAttribute('transform', /^translate\(1 /)
    await speaker.focus()
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.position.x)
      .toBe(1.1)
    // The next key once the plan shows the move, as a person presses it.
    await expect(
      page.getByTestId('room-speaker-speaker-1-position-x'),
    ).toHaveValue('1.1')
    await page.keyboard.press('Shift+ArrowRight')
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.position.x)
      .toBe(1.11)

    // Dragged toward the back: y grows, x and z stay near.
    const before = (await getRoom(request)).speakers[0].position
    const box = await speaker.boundingBox()
    if (!box) throw new Error('speaker not drawn')
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx, cy + 60, { steps: 5 })
    await page.mouse.up()
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.position.y)
      .toBeGreaterThan(before.y + 0.5)
    expect((await getRoom(request)).speakers[0].position.z).toBe(before.z)

    // A mic position: the first is the main listening spot.
    await page.getByTestId('room-add-mic').click()
    await expect(
      page.getByTestId('room-plan-mic-mic-position-1'),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(async () => (await getRoom(request)).micPositions[0]?.primary)
      .toBe(true)
    await page.getByTestId('room-mic-mic-position-1-remove').click()
    await page
      .getByTestId('room-mic-mic-position-1-remove-confirm')
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(page.getByTestId('room-plan-mic-mic-position-1')).toHaveCount(
      0,
    )
    await expect(page.getByTestId('room-detail')).toContainText(
      'Select a speaker or a mic position',
    )
  })

  test('a console ping while a move is saved never puts the speaker back', async ({
    page,
    request,
  }) => {
    await tool(request, 'room_create', {
      name: 'Youth room',
      dimensions: { length: 8, width: 6.5, height: 3 },
    })
    await tool(request, 'room_set_speaker', {
      roomId: 'youth-room',
      name: 'Left',
      position: { x: 3.25, y: 0.5, z: 2 },
    })
    await resetPracticeMixer(request)
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-youth-room').click()
    await page.getByTestId('room-plan-speaker-left').click()

    // The save held on its way, as on a slow network.
    let held: (() => Promise<void>) | undefined
    await page.route('**/api/mixing/tools/room_set_speaker', (route) => {
      held = () => route.continue()
    })
    const roomReads: string[] = []
    page.on('request', (r) => {
      if (r.url().endsWith('/room_get')) roomReads.push(r.url())
    })
    const field = page.getByTestId('room-speaker-left-position-x')
    await field.fill('1')
    await field.press('Enter')
    await expect.poll(() => held !== undefined).toBe(true)

    // The console connects meanwhile: the page reads it again, not the room.
    const statusRead = page.waitForResponse((r) =>
      r.url().endsWith('/api/mixing/status'),
    )
    expect(
      (
        await request.post('/api/mixing/connect', {
          data: { kind: 'practice' },
        })
      ).ok(),
    ).toBe(true)
    await statusRead
    expect(roomReads).toEqual([])
    await expect(field).toHaveValue('1')

    await held?.()
    await expect
      .poll(async () => (await getRoom(request)).speakers[0]?.position.x)
      .toBe(1)
    await expect(field).toHaveValue('1')
    await resetPracticeMixer(request)
  })

  test('on a phone a plan marker is at least 44 px to touch, and the 3D view follows the theme on one canvas', async ({
    page,
    request,
  }) => {
    await tool(request, 'room_create', {
      name: 'Youth room',
      dimensions: { length: 8, width: 6.5, height: 3 },
    })
    await tool(request, 'room_set_speaker', {
      roomId: 'youth-room',
      name: 'Left',
      position: { x: 3.25, y: 0.5, z: 2 },
    })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-youth-room').click()
    const hit = await page
      .getByTestId('room-plan-speaker-left')
      .locator('circle')
      .first()
      .boundingBox()
    expect(hit?.width).toBeGreaterThanOrEqual(44)
    expect(hit?.height).toBeGreaterThanOrEqual(44)

    await openRoomPart(page, 'plan', 'view3d')
    // The theme part needs a drawn canvas: without WebGL there is only the
    // notice, which the next test covers.
    test.skip(!(await hasWebGl2(page)), 'this browser gives no WebGL 2')
    const canvas = page.getByTestId('room-3d').locator('canvas')
    await expect(canvas).toBeVisible()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await canvas.evaluate((el) => {
      el.dataset.first = 'true'
    })
    const dark = await canvas.screenshot()

    // Light: the scene is drawn again in the light tokens, on the same canvas.
    await page.evaluate(() =>
      document.documentElement.classList.replace('dark', 'light'),
    )
    await expect
      .poll(async () => dark.equals(await canvas.screenshot()))
      .toBe(false)

    // A room change (a mic position added) redraws it there too.
    const reread = page.waitForResponse((r) => r.url().endsWith('/room_get'))
    await tool(request, 'room_set_mic_position', {
      roomId: 'youth-room',
      name: 'Pulpit',
      position: { x: 3, y: 4, z: 1.5 },
    })
    await reread
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveAttribute('data-first', 'true')
  })

  test('without WebGL the 3D tab says so in place and the rest of Mixing goes on', async ({
    page,
    request,
  }) => {
    await tool(request, 'room_create', {
      name: 'Youth room',
      dimensions: { length: 8, width: 6.5, height: 3 },
    })
    // A computer that gives the page no WebGL (a blocklisted GPU, Remote Desktop, a VM).
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        kind: string,
        ...rest: unknown[]
      ) {
        if (/webgl/.test(kind)) return null
        return (getContext as (...args: unknown[]) => unknown).call(
          this,
          kind,
          ...rest,
        )
      } as typeof getContext
    })
    const crashes: string[] = []
    page.on('pageerror', (error) => crashes.push(error.message))
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-youth-room').click()

    await openRoomPart(page, 'plan', 'view3d')
    const notice = page.getByTestId('room-3d-unavailable')
    await expect(notice).toContainText('graphics acceleration')
    await expect(page.getByTestId('room-3d')).toHaveCount(0)
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
    expect(crashes).toEqual([])

    // The plan shows the same room, and the room list still works.
    await page.getByTestId('room-3d-show-plan').click()
    await expect(page.getByTestId('room-plan')).toContainText('6.5 m')
    await page.getByTestId('room-list-main').click()
    await expect(page.getByTestId('room-title')).toBeVisible()
  })

  test('pictures are added, captioned and removed', async ({
    page,
    request,
  }) => {
    await tool(request, 'room_create', {
      name: 'Youth room',
      dimensions: { length: 8, width: 6, height: 3 },
    })
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-youth-room').click()
    await openRoomPart(page, 'plan', 'pictures')
    await expect(page.getByTestId('room-pictures-empty')).toBeVisible()

    await page.getByTestId('room-pictures-file').setInputFiles(PICTURE)
    await expect
      .poll(async () => (await getRoom(request)).pictures.length)
      .toBe(1)
    const [picture] = (await getRoom(request)).pictures
    const card = page.getByTestId(`room-picture-${picture.id}`)
    await expect(card.locator('img')).toHaveJSProperty('complete', true)

    await card
      .getByTestId(`room-picture-${picture.id}-caption`)
      .fill('The stage')
    await card.getByTestId(`room-picture-${picture.id}-caption`).press('Enter')
    await expect
      .poll(async () => (await getRoom(request)).pictures[0]?.caption)
      .toBe('The stage')

    await card.getByTestId(`room-picture-${picture.id}-remove`).click()
    await page
      .getByTestId(`room-picture-${picture.id}-remove-confirm`)
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(page.getByTestId('room-pictures-empty')).toBeVisible()
  })

  test('a room is used with the console, then deleted', async ({
    page,
    request,
  }) => {
    await tool(request, 'room_create', { name: 'Youth room' })
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-list-youth-room').click()
    await expect(page.getByTestId('room-plan-empty')).toBeVisible()

    await page.getByTestId('room-more').click()
    await page.getByTestId('room-use').click()
    await expect(page.getByTestId('room-title')).toHaveText('Youth room')
    await expect(page.getByTestId('room-page-youth-room')).toContainText(
      "This console's room",
    )

    await page.getByTestId('room-more').click()
    await page.getByTestId('room-delete').click()
    await page
      .getByTestId('room-delete-confirm')
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(page.getByTestId('room-list-youth-room')).toHaveCount(0)
    await expect(page.getByTestId('room-title')).toHaveText(/./)
    await tool(request, 'room_update', { roomId: 'main', active: true })
  })

  test('on a phone the rooms are chips above the room', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=rooms')
    const chip = page.getByTestId('room-list-main')
    await expect(chip).toBeVisible()
    expect((await chip.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await expect(page.getByTestId('room-add-speaker')).toBeVisible()
  })
})
