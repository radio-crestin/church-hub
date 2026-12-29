import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeWebPageApp } from './helpers/fake-web-page-app'
import { answerOf } from './helpers/heavy-work/answer-of'
import { makeJpeg } from './helpers/screenShare'
import type { PresentationState } from '../../server/src/service/presentation/types'

/**
 * A web page on the screens, as the operator sees it: added to a presentation
 * by its address, got ready while the church sees something else, worked with
 * the mouse, the keyboard or a phone, and shown and hidden by hand alone.
 */

const CAMP = { url: 'https://camp.test/2027', title: 'Summer camp' }

const app = new FakeWebPageApp()
let programId: number

test.beforeEach(async ({ page, request, baseURL }) => {
  await setAppLanguage(page, 'en')
  await page.goto('/')
  app.commands.length = 0
  app.picture = await makeJpeg(page, '#10c010')
  await app.link(baseURL as string)

  programId = await create(request, '/api/schedules', {
    title: 'E2E Web Pages',
    automation: { autoplaySeconds: null },
  })
  await create(request, `/api/schedules/${programId}/items`, {
    slideType: 'announcement',
    slideContent: '<p>Welcome</p>',
  })
})

test.afterEach(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary')
  app.unlink()
  await request.delete(`/api/schedules/${programId}`)
})

async function create(request: APIRequestContext, path: string, data: object) {
  return (await answerOf<{ id: number }>(await request.post(path, { data }))).id
}

const addWebPage = (request: APIRequestContext) =>
  create(request, `/api/schedules/${programId}/items`, {
    media: { itemType: 'web_page', itemConfig: CAMP },
  })

const showWelcome = (request: APIRequestContext) =>
  request.post(`/api/schedules/${programId}/steps/0/present`)

async function onScreens(request: APIRequestContext) {
  const state = await answerOf<PresentationState>(
    await request.get('/api/presentation/state'),
  )
  return state.isHidden ? null : (state.temporaryContent?.type ?? null)
}

/** The one page the desktop app was asked to open last. */
const openedPage = () =>
  app.commands.findLast(({ type }) => type === 'open')?.page ?? ''

const rowOf = (page: Page) =>
  page.getByTestId('schedule-item').filter({ hasText: CAMP.title })

async function centreOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('it is not on the page')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function covers(
  locator: Locator,
  point: { x: number; y: number },
): Promise<boolean> {
  const box = await locator.boundingBox()
  if (!box) return false
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  )
}

test('a page is added by its address, tried first, and never shown by that', async ({
  page,
  request,
}) => {
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await page.getByTestId('schedule-add-item').first().click()
  await page.getByTestId('add-schedule-item-webPage').click()
  const dialog = page.getByTestId('web-page-item-dialog')
  const address = dialog.getByTestId('web-page-item-address')
  const save = dialog.getByTestId('web-page-item-dialog-save')
  const error = dialog.getByTestId('web-page-item-error')

  // Church Hub's own pages can't be put in a page. The field has the keyboard.
  await expect(address).toBeFocused()
  await page.keyboard.type('localhost:3000')
  await expect(error).toContainText('Church Hub’s own pages')
  await expect(save).toBeDisabled()

  // A site that is down now may be up on Sunday.
  await address.fill('dead.test')
  await expect(error).toContainText('doesn’t answer')
  await expect(save).toBeEnabled()

  await address.fill('camp.test/2027')
  await expect(error).toBeHidden()
  await expect(dialog.getByTestId('web-page-item-title')).toHaveAttribute(
    'placeholder',
    CAMP.title,
  )
  await expect(dialog.getByTestId('web-page-picture')).toBeVisible()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(rowOf(page)).toBeVisible()
  expect(await onScreens(request)).toBe('announcement')

  // What was only tried is closed again.
  const tried = openedPage()
  await app.waitFor(tried, { type: 'close' })
})

test('the operator gets a page ready alone, then shows it and takes it off', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()

  const panel = page.getByTestId('web-page-panel')
  await expect(panel.getByTestId('web-page-title')).toHaveText(CAMP.title)
  await expect(panel.getByText('Only you see this page')).toBeVisible()
  await expect(panel.getByTestId('on-screens-strip')).toContainText(
    'On the screens now',
  )
  expect(await onScreens(request)).toBe('announcement')

  // A click lands where it was made, and what is typed goes to the page.
  const stage = panel.getByTestId('web-page-stage')
  await expect(stage.getByTestId('web-page-view')).toBeVisible()
  const box = await stage.boundingBox()
  if (!box) throw new Error('the page is not on the preview')
  await expect(async () => {
    app.commands.length = 0
    await stage.click({ position: { x: box.width / 4, y: box.height / 2 } })
    expect(app.inputsOf(openedOn(app))).toEqual([
      { kind: 'down', x: near(0.25), y: near(0.5), clicks: 1 },
      { kind: 'up', x: near(0.25), y: near(0.5), clicks: 1 },
    ])
  }).toPass()
  app.commands.length = 0
  await stage.dblclick({ position: { x: box.width / 2, y: box.height / 2 } })
  await expect
    .poll(() =>
      app
        .inputsOf(openedOn(app))
        .map((input) => ('clicks' in input ? input.clicks : 0)),
    )
    .toEqual([1, 1, 2, 2])
  await page.keyboard.type('hi')
  await page.keyboard.press('Enter')
  await expect
    .poll(() =>
      app
        .inputsOf(openedOn(app))
        .filter(({ kind }) => kind === 'text' || kind === 'key')
        .map((input) => (input.kind === 'text' ? input.text : 'key')),
    )
    .toEqual(['h', 'i', 'key'])
  expect(await onScreens(request)).toBe('announcement')

  // Pressed twice in a hurry, Show does not take it off again.
  const show = panel.getByTestId('web-page-show')
  const showAt = await centreOf(show)
  await page.mouse.dblclick(showAt.x, showAt.y)
  await expect.poll(() => onScreens(request)).toBe('web_page')
  const hide = panel.getByRole('button', { name: 'Hide' })
  await expect(hide).toBeVisible()
  expect(await covers(hide, showAt)).toBe(false)
  await expect(page.getByTestId('control-room-live')).toBeVisible()

  // Even while the page has the keyboard, Escape takes it off at once.
  await stage.click()
  await page.keyboard.press('Escape')
  await expect.poll(() => onScreens(request)).toBeNull()
  await expect(panel.getByText('Only you see this page')).toBeVisible()
})

test('a page got ready from a presentation is its step: Next goes on after it', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await create(request, `/api/schedules/${programId}/items`, {
    slideType: 'announcement',
    slideContent: '<p>Goodbye</p>',
  })
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await page.getByTestId('web-page-show').click()
  await expect.poll(() => onScreens(request)).toBe('web_page')

  await page.goto(`/schedules/${programId}`)
  await expect(rowOf(page)).toHaveAttribute('data-live', 'true')
  await page.keyboard.press('ArrowRight')
  await expect
    .poll(async () => {
      const { temporaryContent } = await answerOf<PresentationState>(
        await request.get('/api/presentation/state'),
      )
      return JSON.stringify(temporaryContent?.data)
    })
    .toContain('Goodbye')
})

test('a screen in a browser shows the page’s live picture', async ({
  page,
  request,
}) => {
  const screenId = await create(request, '/api/screens', {
    name: `E2E Web Page ${Date.now()}`,
    type: 'primary',
  })
  await addWebPage(request)
  await page.goto(`/screen/${screenId}`)
  await request.post(`/api/schedules/${programId}/steps/1/present`)
  const view = page.getByTestId('web-page-view')
  await expect(view).toBeVisible()
  await expect
    .poll(() =>
      view
        .locator('img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
        .catch(() => 0),
    )
    .toBe(640)
  await request.post('/api/presentation/clear')
  await expect(view).toBeHidden()
  await request.delete(`/api/screens/${screenId}`)
})

test('"View only" keeps clicks and keys from the page', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  const panel = page.getByTestId('web-page-panel')
  await expect(panel.getByTestId('web-page-view')).toBeVisible()
  await panel.getByRole('tab', { name: 'View only' }).click()
  await panel.getByTestId('web-page-stage').click()
  await page.keyboard.type('hello')
  // Turned back on, the next click is the first the page hears of.
  await panel.getByRole('tab', { name: 'Control' }).click()
  await expect(async () => {
    await panel.getByTestId('web-page-stage').click()
    expect(app.inputsOf(openedOn(app)).length).toBeGreaterThan(0)
  }).toPass()
  expect(app.inputsOf(openedOn(app))[0]).toMatchObject({ kind: 'down' })
  expect(
    app.inputsOf(openedOn(app)).filter(({ kind }) => kind === 'text'),
  ).toEqual([])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the touchpad and the keyboard work the page, and Stop has its own place', async ({
    page,
    request,
  }) => {
    await addWebPage(request)
    await showWelcome(request)
    await page.goto(`/schedules/${programId}`)
    await rowOf(page).click()
    const phone = page.getByTestId('web-page-phone')
    await expect(phone.getByTestId('web-page-view')).toBeVisible()

    // A slide moves the pointer to the right, a tap clicks where it is.
    const pad = phone.getByTestId('web-page-touchpad')
    const at = await centreOf(pad)
    await expect(async () => {
      app.commands.length = 0
      await page.mouse.move(at.x, at.y)
      await page.mouse.down()
      await page.mouse.move(at.x + 60, at.y, { steps: 6 })
      await page.mouse.up()
      await pad.click()
      expect(app.inputsOf(openedOn(app))).toHaveLength(2)
    }).toPass()
    const [down] = app.inputsOf(openedOn(app))
    expect(down?.kind === 'down' && down.x).toBeGreaterThan(0.55)

    await phone.getByRole('button', { name: 'Keyboard' }).click()
    await phone.getByTestId('web-page-typing').pressSequentially('hi')
    await expect
      .poll(() =>
        app
          .inputsOf(openedOn(app))
          .map((input) => (input.kind === 'text' ? input.text : ''))
          .join(''),
      )
      .toBe('hi')
    expect(await onScreens(request)).toBe('announcement')

    const bar = page.getByTestId('web-page-controls')
    const showAt = await centreOf(bar.getByTestId('web-page-show'))
    await page.mouse.dblclick(showAt.x, showAt.y)
    await expect.poll(() => onScreens(request)).toBe('web_page')
    const stop = bar.getByTestId('web-page-hide')
    expect(await covers(stop, showAt)).toBe(false)
    await stop.click()
    await expect.poll(() => onScreens(request)).toBeNull()
  })
})

/** The page the app was last told anything of. */
const openedOn = (shell: FakeWebPageApp) => shell.commands.at(-1)?.page ?? ''

/** As close as a click's whole pixels allow. */
const near = (value: number) => ({
  asymmetricMatch: (seen: unknown) =>
    typeof seen === 'number' && Math.abs(seen - value) < 0.01,
})
