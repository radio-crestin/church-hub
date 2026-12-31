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
import { signedInUser } from './helpers/signed-in-user'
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
  app.sectionPicture = await makeJpeg(page, '#c01010', { height: 640 })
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

const addWebPage = (request: APIRequestContext, itemConfig = CAMP) =>
  create(request, `/api/schedules/${programId}/items`, {
    media: { itemType: 'web_page', itemConfig },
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

const rowOf = (page: Page, { title } = CAMP) =>
  page.getByTestId('schedule-item').filter({ hasText: title })

/** The operator's second choice: the page is theirs to work, Show waits at the top right. */
async function setUpFirst(page: Page) {
  await page.getByTestId('web-page-set-up').click()
  await expect(page.getByTestId('web-page-when')).toBeHidden()
}

/** As a hurried hand: the second press comes the moment the first one worked. */
async function pressTwice(
  page: Page,
  button: Locator,
  where?: { x: number; y: number },
) {
  const at = where ?? (await centreOf(button))
  // It watches before the first press, or it could miss what that changes.
  const watching = await button.evaluateHandle((first, { x, y }) => {
    const said = first.textContent
    const second = new Promise<void>((resolve) => {
      const watch = new MutationObserver(() => {
        if (first.isConnected && first.textContent === said) return
        watch.disconnect()
        ;(document.elementFromPoint(x, y) as HTMLElement).click()
        resolve()
      })
      watch.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
    })
    return { second }
  }, at)
  await page.mouse.click(at.x, at.y)
  await watching.evaluate(({ second }) => second)
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('it is not on the page')
  return box
}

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
  // The page's own name, to keep or to write on.
  const name = dialog.getByTestId('web-page-item-title')
  await expect(name).toHaveValue(CAMP.title)
  await name.fill(`${CAMP.title} 27`)
  await expect(dialog.getByTestId('web-page-picture')).toBeVisible()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(rowOf(page)).toContainText(`${CAMP.title} 27`)
  expect(await onScreens(request)).toBe('announcement')

  // What was only tried is closed again.
  const tried = openedPage()
  await app.waitFor(tried, { type: 'close' })
})

/** The web pages the program holds, in its order. */
async function addresses(request: APIRequestContext) {
  const { items } = await answerOf<{
    items: { itemType: string; itemConfig: { url: string } }[]
  }>(await request.get(`/api/schedules/${programId}`))
  return items
    .filter(({ itemType }) => itemType === 'web_page')
    .map(({ itemConfig }) => itemConfig.url)
}

test('an address typed in Add goes in with Enter, by its own name', async ({
  page,
  request,
}) => {
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await expect(rowOf(page, { url: '', title: 'Welcome' })).toBeVisible()
  const window = page.getByTestId('add-schedule-item-modal')
  const problem = window.getByTestId('add-item-problem')

  // One of Church Hub's own is refused, however often Enter is pressed.
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('http://localhost:3000')
  await page.keyboard.press('Enter')
  await expect(problem).toContainText('Church Hub’s own pages')
  await page.keyboard.press('Enter')
  await expect(
    window.getByTestId('add-schedule-item-preview-add'),
  ).toBeDisabled()

  // One that doesn't answer is said first; a second Enter adds it all the same.
  const search = window.getByTestId('add-item-search')
  await search.fill('dead.test')
  await page.keyboard.press('Enter')
  await expect(problem).toContainText('doesn’t answer')
  await expect(window).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(window).toBeHidden()
  await expect.poll(() => addresses(request)).toEqual(['https://dead.test/'])

  // Enter at once: it waits for the page's name, no more.
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('camp.test/2027')
  await page.keyboard.press('Enter')
  await expect(window).toBeHidden()
  await expect
    .poll(() => addresses(request))
    .toEqual(['https://dead.test/', CAMP.url])
  await expect(page.getByTestId('schedule-item').last()).toContainText(
    CAMP.title,
  )
  expect(await onScreens(request)).toBe('announcement')

  // What was only tried is closed again.
  await app.waitFor(openedPage(), { type: 'close' })
})

test('a page still loading holds up nothing that is added after it', async ({
  page,
  request,
}) => {
  // One no other spec has shown: a known address isn't looked at again.
  const address = `camp.test/${Date.now()}`
  app.loadsAtOnce = false
  try {
    await page.goto(`/schedules/${programId}`)
    await expect(page.getByTestId('schedule-item')).toHaveCount(1)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(address)
    // The look at it has begun, and goes on for ever.
    await expect.poll(openedPage).not.toBe('')
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('Ioan 3:16')
    await expect(page.getByRole('option', { selected: true })).toContainText(
      'Ioan 3:16',
    )
    await page.keyboard.press('Enter')
    const rows = page.getByTestId('schedule-item')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('camp.test')
    await expect(rows.nth(2)).toContainText('Ioan 3:16')
    expect(await addresses(request)).toEqual([`https://${address}`])
  } finally {
    app.loadsAtOnce = true
  }
})

test('an address used before is the one chosen when it is typed in full', async ({
  page,
  request,
}) => {
  // The church's own site, then one of its pages, each shown by hand.
  const site = { url: 'https://parish.test/', title: 'Parish' }
  const live = { url: 'https://parish.test/live', title: 'Parish live' }
  await addWebPage(request, site)
  await addWebPage(request, live)
  for (const step of [1, 2])
    await request.post(`/api/schedules/${programId}/steps/${step}/present`)
  await expect
    .poll(async () => {
      const { used } = await answerOf<{ used: { url: string }[] }>(
        await request.get('/api/web-pages'),
      )
      return used.slice(0, 2).map(({ url }) => url)
    })
    .toEqual([live.url, site.url])

  await page.goto(`/schedules/${programId}`)
  await expect(rowOf(page, live)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('parish.test')
  await expect(page.getByRole('option')).toHaveCount(2)
  await page.keyboard.press('Enter')
  await expect
    .poll(() => addresses(request))
    .toEqual([site.url, live.url, site.url])
})

test('Enter waits for the name of a page, not until all of it has loaded', async ({
  page,
  request,
}) => {
  const address = `camp.test/${Date.now()}-named`
  app.loadsAtOnce = false
  try {
    await page.goto(`/schedules/${programId}`)
    await expect(page.getByTestId('schedule-item')).toHaveCount(1)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(address)
    await expect.poll(openedPage).not.toBe('')
    await page.keyboard.press('Enter')
    const search = page.getByTestId('add-item-search')
    await expect(
      page.getByTestId('add-schedule-item-preview-add'),
    ).toBeDisabled()
    await expect(search).toBeVisible()

    app.report({ page: openedPage(), title: CAMP.title, canGoBack: false })
    await expect(search).toBeHidden()
    await expect(rowOf(page)).toBeVisible()
    expect(await addresses(request)).toEqual([`https://${address}`])
  } finally {
    app.loadsAtOnce = true
  }
})

test('who prepares presentations but does not present adds a page too, and opens none', async ({
  browser,
  request,
  baseURL,
}) => {
  const url = baseURL as string
  const token = await signedInUser(request, url, [
    'programs.view',
    'programs.edit',
    'songs.view',
  ])
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  })
  try {
    await context.addCookies([{ name: 'user_auth', value: token, url }])
    const page = await context.newPage()
    await page.goto(`/schedules/${programId}`)
    await expect(page.getByTestId('schedule-item')).toHaveCount(1)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('camp.test/2027')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()
    await expect.poll(() => addresses(request)).toEqual([CAMP.url])
    expect(openedPage()).toBe('')
  } finally {
    await context.close()
  }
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
  await setUpFirst(page)
  const opened = openedPage()
  const stage = panel.getByTestId('web-page-stage')
  await expect(stage.getByTestId('web-page-view')).toBeVisible()

  // Until it is clicked the keys are the app's: Add opens beside it too, with
  // the queue put away, and closing it takes nothing off the screens.
  await page.keyboard.press('ControlOrMeta+k')
  const search = page.getByTestId('add-item-search')
  await expect(search).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(search).toBeHidden()
  expect(await onScreens(request)).toBe('announcement')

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

  // One button shows and hides it. Pressed twice in a hurry, it doesn't undo
  // itself, either way.
  const show = panel.getByRole('button', { name: 'Show the web page' })
  const hide = panel.getByRole('button', { name: 'Hide the web page' })
  await pressTwice(page, show)
  await expect(hide).toBeEnabled()
  expect(await onScreens(request)).toBe('web_page')
  await expect(show).toHaveCount(0)
  await pressTwice(page, hide)
  await expect(show).toBeEnabled()
  expect(await onScreens(request)).toBeNull()
  await expect(hide).toHaveCount(0)

  // The page is as it was left: the same one, never opened or sent anywhere again.
  expect(
    app
      .of(opened)
      .filter(({ type }) => /open|close|navigate|reload/.test(type)),
  ).toEqual([])
  await show.click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  await expect(page.getByTestId('control-room-live')).toBeVisible()

  // Even while the page has the keyboard, Escape takes it off at once.
  await stage.click()
  await page.keyboard.press('Escape')
  await expect.poll(() => onScreens(request)).toBeNull()
  await expect(panel.getByText('Only you see this page')).toBeVisible()
})

test('a page opened to be shown asks over it: now, or set up first, with Show at the top right', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  const panel = page.getByTestId('web-page-panel')
  const stage = panel.getByTestId('web-page-stage')
  const show = panel.getByTestId('web-page-show')
  await expect(stage.getByTestId('web-page-view')).toBeVisible()
  await expect(show).toHaveText('Show the web page')
  await expect(show).toHaveCount(1)
  const setUp = panel.getByRole('button', {
    name: 'Let me set up the screen first',
  })
  for (const choice of [show, setUp])
    expect(await covers(stage, await centreOf(choice))).toBe(true)

  // Until one is chosen, a click beside them does nothing, here or there.
  const picture = await boxOf(stage)
  const beside = { x: picture.x + 20, y: picture.y + 20 }
  await page.mouse.click(beside.x, beside.y)
  await page.mouse.wheel(0, 100)
  await expect(setUp).toBeVisible()

  // Left and come back to, it still asks; so it does opened once more.
  await page.goBack()
  await page.goForward()
  await expect(setUp).toBeVisible()
  await setUpFirst(page)
  expect(app.inputsOf(openedPage())).toEqual([])
  await page.goBack()
  await rowOf(page).click()
  await setUpFirst(page)

  // There is one Show, at the top right, over nothing of the page.
  await expect(show).toHaveCount(1)
  await expect
    .poll(async () => {
      const [frame, box] = [await boxOf(panel), await boxOf(show)]
      const right = frame.x + frame.width - (box.x + box.width)
      return Math.max(right, box.y - frame.y) < 32
    })
    .toBe(true)
  const { y, height } = await boxOf(show)
  expect(y + height).toBeLessThanOrEqual((await boxOf(stage)).y)
  await expect(async () => {
    await page.mouse.click(beside.x, beside.y)
    expect(app.inputsOf(openedPage()).length).toBeGreaterThan(0)
  }).toPass()
  expect(await onScreens(request)).toBe('announcement')

  await show.click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  await expect(show).toHaveCount(0)

  // Taken off and put back by another device, the button says so.
  const hide = panel.getByRole('button', { name: 'Hide the web page' })
  await expect(hide).toBeVisible()
  await request.post('/api/presentation/clear')
  await expect(show).toBeVisible()
  await expect(hide).toHaveCount(0)
  await expect(setUp).toHaveCount(0)
  await request.post('/api/presentation/show')
  await expect(hide).toBeVisible()
  await expect(show).toHaveCount(0)
})

test('the second press of a hurried Show never reaches the page the church sees', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  const panel = page.getByTestId('web-page-panel')
  await expect(panel.getByTestId('web-page-view')).toBeVisible()
  const show = panel.getByTestId('web-page-show')
  const at = await centreOf(show)
  // The moment the page is known to be on the screens, whatever that took.
  const pressed = page.evaluate(
    ({ x, y }) =>
      new Promise<string | undefined>((resolve) => {
        const watch = new MutationObserver(() => {
          if (!document.querySelector('[data-testid="control-room-live"]'))
            return
          watch.disconnect()
          const target = document.elementFromPoint(x, y)
          const stage = target?.closest('[data-testid="web-page-stage"]')
          resolve(stage ? 'the page' : 'nothing of it')
        })
        watch.observe(document.body, { subtree: true, childList: true })
      }),
    at,
  )
  await page.mouse.click(at.x, at.y)
  expect(await pressed).toBe('nothing of it')
  await expect.poll(() => onScreens(request)).toBe('web_page')
  // And soon after, the page is worked as before.
  await expect(async () => {
    await page.mouse.click(at.x, at.y)
    expect(app.inputsOf(openedPage()).length).toBeGreaterThan(0)
  }).toPass()

  // Shown and taken off, it asks no more: Show waits at the top right.
  await panel.getByRole('button', { name: 'Hide the web page' }).click()
  await expect(show).toBeVisible()
  await expect(panel.getByTestId('web-page-set-up')).toHaveCount(0)
})

test('a hurried double Show closes no page, however the row at the top breaks', async ({
  page,
  request,
}) => {
  const long = {
    url: 'https://conference.test/',
    title: 'National conference of Christian youth, Iasi 2027: registration',
  }
  await addWebPage(request, long)
  const panel = page.getByTestId('web-page-panel')
  const show = panel.getByTestId('web-page-show')
  const hide = panel.getByTestId('web-page-hide')
  await page.goto(`/schedules/${programId}`)
  await rowOf(page, long).click()
  await setUpFirst(page)
  // With this title the row goes from two lines to one at some of these.
  for (let width = 1100; width <= 1300; width += 50) {
    await page.setViewportSize({ width, height: 800 })
    await expect(show).toBeEnabled()
    const { x, y, width: wide, height } = await boxOf(show)
    // Its right end, over what closes the page a line below.
    await pressTwice(page, show, { x: x + wide - 12, y: y + height / 2 })
    await expect(hide, `${width} px wide`).toBeEnabled()
    expect(await onScreens(request)).toBe('web_page')
    await expect(panel.getByRole('tab', { name: 'Control' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await hide.click()
  }
})

test('Enter pressed twice in a hurry puts nothing on the screens', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  const panel = page.getByTestId('web-page-panel')
  const show = panel.getByTestId('web-page-show')
  const hide = panel.getByTestId('web-page-hide')
  const enterTwice = async (id: string) => {
    const button = panel.getByTestId(id)
    // The keyboard brings it the focus, as Tab does.
    await button.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
    // Looked at on every frame, so that the second press is a hurried one.
    await page.waitForFunction(
      (sought) =>
        !document
          .querySelector(`[data-testid="${sought}"]`)
          ?.checkVisibility({ visibilityProperty: true }),
      id,
    )
    await page.keyboard.press('Enter')
    // Time is what is tested: nothing goes up in the moment after.
    await page.waitForTimeout(500)
    expect(await onScreens(request)).toBeNull()
  }
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await show.click()
  await expect(hide).toBeEnabled()
  await enterTwice('web-page-hide')

  // Opened again, off the screens but the last thing on them.
  await page.goBack()
  await rowOf(page).click()
  await enterTwice('web-page-set-up')
})

test('a page got ready keeps the preview, whatever page goes on the screens', async ({
  page,
  request,
}) => {
  const photos = { url: 'https://camp.test/photos', title: 'Camp photos' }
  await addWebPage(request)
  await addWebPage(request, photos)
  await page.goto(`/schedules/${programId}`)
  app.loadsAtOnce = false
  await rowOf(page).click()
  const panel = page.getByTestId('web-page-panel')
  await expect(panel.getByTestId('web-page-title')).toHaveText(CAMP.title)
  const camp = openedPage()
  await panel.getByTestId('web-page-show').click()

  // While the first is on its way to the screens, the operator opens another.
  await page.goBack()
  await rowOf(page, photos).click()
  await expect(panel.getByTestId('web-page-title')).toHaveText(photos.title)
  const next = openedPage()
  expect(next).not.toBe(camp)
  app.load(next)
  app.load(camp)
  app.loadsAtOnce = true
  await expect.poll(() => onScreens(request)).toBe('web_page')
  await expect(panel.getByTestId('on-screens-strip')).toContainText(CAMP.title)
  await expect(panel.getByTestId('web-page-title')).toHaveText(photos.title)

  // What is clicked and typed now is never the page's the church sees.
  await setUpFirst(page)
  const stage = panel.getByTestId('web-page-stage')
  await expect(stage.getByTestId('web-page-view')).toBeVisible()
  await expect(async () => {
    await stage.click()
    await page.keyboard.type('a')
    expect(app.inputsOf(next).some(({ kind }) => kind === 'text')).toBe(true)
  }).toPass()
  expect(app.inputsOf(camp)).toEqual([])

  // Its picture below gives the preview back to it.
  await panel
    .getByRole('button', { name: 'Back to what is on the screens' })
    .click()
  await expect(panel.getByTestId('web-page-title')).toHaveText(CAMP.title)
  await expect(panel.getByRole('button', { name: 'Hide' })).toBeVisible()
})

test('a page opened beside Share is searched from the top, and waits until it is needed', async ({
  page,
  request,
}) => {
  await showWelcome(request)
  await page.goto('/present')
  const button = page.getByTestId('control-room-web-page')
  await expect(button).toHaveText('Web page')
  await button.click()

  // It leads nowhere yet: one types at once, whatever the page still does.
  const panel = page.getByTestId('web-page-panel')
  const address = panel.getByTestId('web-page-address')
  await expect(address).toBeFocused()
  await expect(address).toHaveValue('')
  await expect(address).toHaveAttribute('placeholder', /Search Google/)
  const opened = openedPage()
  await page.keyboard.type('weather')
  app.report({ page: opened, url: 'https://www.google.com/?hl=ro' })
  app.report({ page: opened, title: 'Google', loaded: true })
  await expect(panel.getByTestId('web-page-title')).toHaveText('Google')
  await page.keyboard.type(' in Cluj')
  await expect(address).toHaveValue('weather in Cluj')
  await page.keyboard.press('Enter')
  const url = 'https://www.google.com/search?q=weather+in+Cluj'
  await app.waitFor(opened, { type: 'navigate', url })
  // The keyboard is the app's again, not the address's.
  await expect(address).not.toBeFocused()
  await expect(address).toHaveValue('weather in Cluj')
  app.report({ page: opened, url, title: 'Weather in Cluj', loaded: true })
  await expect(address).toHaveValue(url.replace('https://', ''))
  expect(await onScreens(request)).toBe('announcement')

  // Pressed again while the page is there, the next thing is typed.
  await button.click()
  await expect(address).toBeFocused()
  await page.keyboard.type('camp.test')
  await page.keyboard.press('Enter')
  await app.waitFor(opened, { type: 'navigate', url: 'https://camp.test/' })
  // Until the page leaves, the address is the one it is at.
  await expect(address).toHaveValue(url.replace('https://', ''))

  // Left for what is on the screens, it waits under its own name.
  await panel
    .getByRole('button', { name: 'Back to what is on the screens' })
    .click()
  await expect(panel).toBeHidden()
  await expect(button).toHaveText('Weather in Cluj')
  await button.click()
  await expect(panel.getByTestId('web-page-title')).toHaveText(
    'Weather in Cluj',
  )
  expect(app.commands.filter(({ type }) => type === 'open')).toHaveLength(1)

  await panel.getByRole('button', { name: 'Show the web page' }).click()
  await expect.poll(() => onScreens(request)).toBe('web_page')

  // The next one is got ready while that one is on the screens.
  await expect(button).toHaveText('Web page')
  await button.click()
  await expect(address).toHaveValue('')
  await expect(panel.getByText('Only you see this page')).toBeVisible()
  expect(openedPage()).not.toBe(opened)
  expect(await onScreens(request)).toBe('web_page')
})

test('the address is always the one the page is at, whatever was typed', async ({
  page,
  request,
}) => {
  await showWelcome(request)
  await page.goto('/present')
  await page.getByTestId('control-room-web-page').click()
  const address = page.getByTestId('web-page-address')
  await expect(address).toBeFocused()
  const opened = openedPage()
  const goTo = async (typed: string) => {
    await address.fill(typed)
    await address.press('Enter')
    await expect(address).not.toBeFocused()
  }
  const isAt = async (url: string) => {
    app.report({ page: opened, url, title: url, loaded: true })
    await expect(page.getByTestId('web-page-title')).toHaveText(url)
  }

  // Back at a site, or never let go by it, what was typed there is gone.
  await goTo('hostile.test')
  await isAt('https://hostile.test/')
  await goTo('bank.test')
  await expect(address).toHaveValue('hostile.test')
  await isAt('https://bank.test/')
  await expect(address).toHaveValue('bank.test')
  await isAt('https://hostile.test/')
  await expect(address).toHaveValue('hostile.test')

  // Only Google itself is as good as no address, not who takes its name.
  await isAt('https://www.google.com/')
  await expect(address).toHaveValue('')
  await isAt('https://www.google.hostile.test/')
  await expect(address).toHaveValue('www.google.hostile.test')
})

test('an address that can’t be used stays to be put right', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await setUpFirst(page)
  const address = page.getByTestId('web-page-address')
  const typed = 'dead.test/photos'
  await address.fill(typed)
  await address.press('Enter')
  await expect(page.getByText(/This page doesn’t answer/)).toBeVisible()
  await expect(address).toHaveValue(typed)
  await expect(address).toBeFocused()
  await address.blur()
  await expect(address).toHaveValue('camp.test/2027')
})

test('after a button of the preview, one goes on typing in the page', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await page.getByTestId('web-page-show').click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  const panel = page.getByTestId('web-page-panel')
  await expect(async () => {
    await panel.getByTestId('web-page-stage').click()
    expect(app.inputsOf(openedOn(app)).length).toBeGreaterThan(0)
  }).toPass()
  const shown = openedOn(app)
  for (const name of ['Larger', 'Reload', 'Turn its sound off']) {
    await panel.getByRole('button', { name }).click()
    // The app's own shortcut to take a page off the screens.
    await page.keyboard.type('b')
  }
  await expect
    .poll(() => app.inputsOf(shown).filter(({ kind }) => kind === 'text'))
    .toHaveLength(3)
  expect(await onScreens(request)).toBe('web_page')
})

test('resting on the sound button opens the volume, and a press turns the sound off and on', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await setUpFirst(page)
  const panel = page.getByTestId('web-page-panel')
  const sound = panel.getByTestId('web-page-sound')
  const volume = page.getByTestId('web-page-volume')
  const slider = volume.getByRole('slider', { name: 'Page volume' })
  const opened = openedOn(app)

  // Before it is shown.
  await expect(volume).toHaveCount(0)
  await sound.hover()
  await expect(slider).toHaveValue('100')
  // Time is what is tested: the button's tooltip would come over it by then.
  await page.waitForTimeout(700)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  const track = await boxOf(slider)
  const y = track.y + track.height / 2
  const dragTo = async (part: number) => {
    await page.mouse.move(track.x + track.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width * part, y, { steps: 8 })
    await page.mouse.up()
  }
  await dragTo(0.25)
  const quiet = Number(await slider.inputValue())
  expect(quiet).toBeGreaterThan(10)
  expect(quiet).toBeLessThan(40)
  await expect.poll(() => app.volumeOf(opened)).toBe(quiet)
  expect(app.isHeard(opened)).toBe(false)

  // On the screens: the button's press keeps the volume it comes back to.
  await panel.getByTestId('web-page-show').click()
  await expect.poll(() => app.isHeard(opened)).toBe(true)
  await sound.click()
  await expect.poll(() => app.isHeard(opened)).toBe(false)
  await expect(sound).toHaveAccessibleName('Turn its sound on')
  await expect(slider).toHaveValue('0')
  await sound.click()
  await expect.poll(() => app.isHeard(opened)).toBe(true)
  await expect(slider).toHaveValue(String(quiet))
  expect(app.volumeOf(opened)).toBe(quiet)

  // Drawn down to nothing, the button brings back what was heard before.
  await dragTo(0)
  await expect.poll(() => app.volumeOf(opened)).toBe(0)
  await expect(sound).toHaveAccessibleName('Turn its sound on')
  await sound.click()
  await expect.poll(() => app.volumeOf(opened)).toBe(quiet)
  await expect(slider).toHaveValue(String(quiet))

  await page.mouse.move(5, 5)
  await expect(volume).toHaveCount(0)
})

test('the open volume keeps no key from the page or the screens', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  await page.getByTestId('web-page-show').click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  const panel = page.getByTestId('web-page-panel')
  const sound = panel.getByTestId('web-page-sound')
  const slider = page.getByTestId('web-page-volume-slider')
  const opened = openedOn(app)
  await expect(async () => {
    await panel.getByTestId('web-page-stage').click()
    expect(app.inputsOf(opened).length).toBeGreaterThan(0)
  }).toPass()

  // Moved with the mouse, one goes on typing in the page.
  await sound.hover()
  await slider.click()
  await expect.poll(() => app.volumeOf(opened)).toBe(50)
  // Time is what is tested: it stays open for as long as the mouse is there.
  await page.waitForTimeout(500)
  await expect(slider).toBeVisible()
  await page.keyboard.type('b')
  await expect
    .poll(() => app.inputsOf(opened).at(-1))
    .toEqual({ kind: 'text', text: 'b' })
  expect(await onScreens(request)).toBe('web_page')

  // With the keyboard: Tab goes in, the arrows move it and nothing else.
  await sound.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(sound).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(slider).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => app.volumeOf(opened)).toBe(55)
  expect(await onScreens(request)).toBe('web_page')
  await page.keyboard.press('Escape')
  await expect(sound).toBeFocused()
  expect(await onScreens(request)).toBe('web_page')

  // A mouse that merely rests there leaves Escape what it always is.
  await page.mouse.move(5, 5)
  await expect(slider).toHaveCount(0)
  await sound.evaluate((it) => it.blur())
  await sound.hover()
  await expect(slider).toBeVisible()
  await page.keyboard.press('Escape')
  await expect.poll(() => onScreens(request)).toBeNull()
})

test('left for another page, the preview lets go of the page and takes no key', async ({
  page,
  request,
}) => {
  /** The live pictures this browser is watching. */
  const watched = new Set<string>()
  page.on('websocket', (socket) => {
    if (!/\/api\/web-pages\/[^/]+\/stream/.test(socket.url())) return
    watched.add(socket.url())
    socket.on('close', () => watched.delete(socket.url()))
  })
  await addWebPage(request)
  await page.goto(`/schedules/${programId}`)
  // It opens in the control room.
  await rowOf(page).click()
  await setUpFirst(page)
  const stage = page.getByTestId('web-page-stage')
  await expect(stage.getByTestId('web-page-view')).toBeVisible()
  await expect(async () => {
    await stage.click()
    expect(app.inputsOf(openedOn(app)).length).toBeGreaterThan(0)
  }).toPass()
  const opened = openedOn(app)
  await expect.poll(() => watched.size).toBe(1)
  // More than one click may be on its way: all have come once the key after them has.
  await page.keyboard.type('a')
  await expect
    .poll(() => app.inputsOf(opened).some(({ kind }) => kind === 'text'))
    .toBe(true)

  // Left with the button down, as by a shortcut: it is let go in the page.
  app.commands.length = 0
  const { x, y } = await centreOf(stage)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.goBack()
  await expect(page).toHaveURL(/schedules/)
  await expect
    .poll(() => app.inputsOf(opened).map(({ kind }) => kind))
    .toEqual(['down', 'up'])
  await page.mouse.up()
  await expect.poll(() => watched.size).toBe(0)
  await page.keyboard.type('hello')
  await page.keyboard.press('Enter')

  // Back, it is there again, and takes the keys once it is clicked.
  await page.goForward()
  await expect(stage.getByTestId('web-page-view')).toBeVisible()
  await expect.poll(() => watched.size).toBe(1)
  await page.mouse.move(x + 20, y)
  await page.keyboard.type('x')
  expect(app.inputsOf(opened).map(({ kind }) => kind)).toEqual(['down', 'up'])
  await expect(async () => {
    await page.mouse.wheel(0, 100)
    expect(app.inputsOf(opened).map(({ kind }) => kind)).toContain('wheel')
  }).toPass()
  await stage.click()
  await page.keyboard.type('x')
  await expect
    .poll(() => app.inputsOf(opened).map(({ kind }) => kind))
    .toContain('text')
})

test('the add window left open on an address has its page open again on return', async ({
  page,
}) => {
  await page.goto(`/schedules/${programId}`)
  await page.locator('a[href^="/gallery"]').first().click()
  await expect(page).toHaveURL(/gallery/)
  await page.goBack()
  // It answers its keys once it runs again, right after its first paint.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByTestId('add-item-search')).toBeFocused({
      timeout: 500,
    })
  }).toPass()
  // One no other spec has shown: a known address isn't looked at again.
  await page.keyboard.type(`camp.test/${Date.now()}`)
  const picture = page.getByTestId('web-page-picture')
  await expect(picture).toBeVisible()
  const first = openedPage()

  await page.goForward()
  await expect(page).toHaveURL(/gallery/)
  await app.waitFor(first, { type: 'close' })
  await page.goBack()
  await expect.poll(openedPage).not.toBe(first)
  await expect(picture).toBeVisible()
  expect(app.of(openedPage()).map(({ type }) => type)).not.toContain('close')
})

test('a long address takes no more room in a presentation than a short one', async ({
  page,
  request,
}) => {
  const form = {
    url: `https://long.example.org/form?${'group=youth&'.repeat(12)}`,
    title: 'Sign-up form',
  }
  await addWebPage(request)
  await addWebPage(request, form)
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(`/schedules/${programId}`)
    await expect(rowOf(page, form)).toBeVisible()
    const short = await rowOf(page).boundingBox()
    const long = await rowOf(page, form).boundingBox()
    expect(long?.height).toBe(short?.height)
  }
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

  // A section of the page chosen: the screen shows that alone, then all of it again.
  const height = () =>
    view
      .locator('img')
      .evaluate((img: HTMLImageElement) => img.naturalHeight)
      .catch(() => 0)
  const choose = (section: object | null) =>
    request.post(`/api/web-pages/${openedPage()}/section`, {
      data: { section },
    })
  await choose({ x: 0, y: 0, width: 0.25, height: 0.5 })
  await expect.poll(height).toBe(640)
  await choose(null)
  await expect.poll(height).toBe(360)
  await request.post('/api/presentation/clear')
  await expect(view).toBeHidden()
  await request.delete(`/api/screens/${screenId}`)
})

/** Drags over the page's picture, from one part of it to another. */
async function drag(
  page: Page,
  [fromX, fromY]: [number, number],
  [toX, toY]: [number, number],
  beforeLettingGo?: () => Promise<void>,
) {
  const { x, y, width, height } = await boxOf(
    page.getByTestId('web-page-stage'),
  )
  await page.mouse.move(x + fromX * width, y + fromY * height)
  await page.mouse.down()
  await page.mouse.move(x + toX * width, y + toY * height, { steps: 5 })
  await beforeLettingGo?.()
  await page.mouse.up()
}

/** What the desktop app was asked to show of the page, each time. */
const askedSections = () =>
  app.commands.flatMap((command) =>
    command.type === 'section' ? [command.section] : [],
  )

const sectionOf = (x: number, y: number, width: number, height: number) => ({
  x: near(x),
  y: near(y),
  width: near(width),
  height: near(height),
})

test('the section drawn on the preview is what the screens are to show, once it is used', async ({
  page,
  request,
}) => {
  await addWebPage(request)
  await showWelcome(request)
  await page.goto(`/schedules/${programId}`)
  await rowOf(page).click()
  const panel = page.getByTestId('web-page-panel')
  await expect(panel.getByTestId('web-page-view')).toBeVisible()
  await setUpFirst(page)
  const choose = panel.getByTestId('web-page-section-start')
  const use = panel.getByTestId('web-page-section-use')
  const drawn = panel.getByTestId('web-page-section')

  await choose.click()
  await expect(use).toBeDisabled()
  // Text selected in the app is not what a drag takes along.
  await page.keyboard.press('ControlOrMeta+a')
  await drag(page, [0.1, 0.2], [0.6, 0.7])
  // Moved by its middle, and pulled by a corner and a side.
  await drag(page, [0.3, 0.4], [0.4, 0.4])
  await drag(page, [0.7, 0.7], [0.8, 0.9])
  await drag(page, [0.2, 0.5], [0.1, 0.6])
  // The arrow keys move it, wherever was clicked last, and no key moves the slides.
  await panel.getByText('Move it or pull its corners').click()
  for (const key of ['ArrowRight', 'PageDown', 'Space']) {
    await page.keyboard.press(key)
  }
  await expect(use).toBeEnabled()
  expect(askedSections()).toEqual([])
  await use.click()
  await expect.poll(askedSections).toEqual([sectionOf(0.11, 0.2, 0.7, 0.7)])
  await expect(use).toBeHidden()
  await expect(drawn).toBeVisible()
  // None of it was for the page, nor for the screens.
  expect(app.inputsOf(openedPage())).toEqual([])
  expect(await onScreens(request)).toBe('announcement')

  // The page goes on being used, beside its section too.
  await expect(async () => {
    app.commands.length = 0
    const { width, height } = await boxOf(panel.getByTestId('web-page-stage'))
    const position = { x: width * 0.9, y: height * 0.1 }
    await panel.getByTestId('web-page-stage').click({ position })
    expect(app.inputsOf(openedOn(app))[0]).toMatchObject({
      kind: 'down',
      x: near(0.9),
      y: near(0.1),
    })
  }).toPass()

  // On the screens: they keep the section while another is drawn, and Escape
  // leaves the tool, not the screens.
  await panel.getByTestId('web-page-show').click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  app.commands.length = 0
  await choose.click()
  await drag(page, [0.95, 0.95], [0.02, 0.05], async () => {
    await page.keyboard.press('Escape')
    await expect(use).toBeHidden()
  })
  await expect(drawn).toBeVisible()
  await choose.click()
  // A drag of a few pixels, at the page's edge: as small as a section can be, and
  // it says so before the hand lets go. What was drawn then is what is used.
  const partOfPage = async () => {
    const page = await boxOf(panel.getByTestId('web-page-stage'))
    const { x, y, width, height } = await boxOf(drawn)
    return [x - page.x, width, y - page.y, height].map(
      (size, i) => size / (i < 2 ? page.width : page.height),
    )
  }
  let held: number[] = []
  await drag(page, [0.97, 0.05], [0.99, 0.08], async () => {
    await expect(panel.getByText("can't be smaller")).toBeVisible()
    held = await partOfPage()
  })
  expect(app.commands).toEqual([])
  expect(await onScreens(request)).toBe('web_page')
  await use.click()
  await expect(use).toBeHidden()
  expect(await partOfPage()).toEqual(held.map(near))
  const [smallest] = askedSections()
  expect(Math.max(smallest?.width ?? 0, smallest?.height ?? 0)).toBeCloseTo(0.2)
  expect((smallest?.x ?? 0) + (smallest?.width ?? 0)).toBeLessThanOrEqual(1.001)

  await panel.getByTestId('web-page-section-clear').click()
  await expect.poll(() => askedSections().at(-1)).toBeNull()
  await expect(drawn).toBeHidden()
  expect(await onScreens(request)).toBe('web_page')

  // Shown while one is drawn, the page goes up with that one, never whole.
  await panel.getByTestId('web-page-hide').click()
  await expect.poll(() => onScreens(request)).toBeNull()
  app.commands.length = 0
  await choose.click()
  await drag(page, [0.2, 0.2], [0.7, 0.7])
  await panel.getByTestId('web-page-show').click()
  await expect.poll(() => onScreens(request)).toBe('web_page')
  const order = app.commands.map(({ type }) => type)
  expect(askedSections()).toEqual([sectionOf(0.2, 0.2, 0.5, 0.5)])
  expect(order.indexOf('section')).toBeLessThan(order.indexOf('sound'))
  // The tool gone, Escape is the way off the screens again.
  await page.keyboard.press('Escape')
  await expect.poll(() => onScreens(request)).toBeNull()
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
  await setUpFirst(page)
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
  const size = { width: 390, height: 844 }
  test.use({ viewport: size, screen: size, hasTouch: true })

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

    // Asked over the picture first, as on a computer.
    const show = phone.getByTestId('web-page-show')
    const stage = phone.getByTestId('web-page-stage')
    expect(await covers(stage, await centreOf(show))).toBe(true)
    await setUpFirst(page)
    await expect(show).toHaveCount(1)
    expect(await covers(stage, await centreOf(show))).toBe(false)
    const picture = await boxOf(stage)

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

    // A finger on the picture takes the page along: a third of the way down
    // the picture is a third of the screens' height.
    app.commands.length = 0
    const finger = await page.context().newCDPSession(page)
    const x = picture.x + picture.width / 2
    const from = picture.y + picture.height * 0.8
    for (const [type, y] of [
      ['touchStart', from],
      ['touchMove', from - picture.height / 6],
      ['touchMove', from - picture.height / 3],
      ['touchEnd', null],
    ] as const) {
      const touchPoints = y === null ? [] : [{ x, y }]
      await finger.send('Input.dispatchTouchEvent', { type, touchPoints })
    }
    const screens = await answerOf<{ type: string; height: number }[]>(
      await request.get('/api/screens'),
    )
    const height =
      screens.find(({ type }) => type === 'primary')?.height ?? 1080
    await expect
      .poll(() =>
        app
          .inputsOf(openedOn(app))
          .reduce(
            (sum, input) => sum + (input.kind === 'wheel' ? input.dy : 0),
            0,
          ),
      )
      .toBeCloseTo(height / 3, -1)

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

    // Another field tapped: the box starts empty, and rubs nothing out there.
    app.commands.length = 0
    await phone.getByTestId('web-page-stage').click()
    await expect(phone.getByTestId('web-page-typing')).toHaveValue('')
    await phone.getByTestId('web-page-typing').pressSequentially('x')
    await expect
      .poll(() => app.inputsOf(openedOn(app)).map(({ kind }) => kind))
      .toEqual(['down', 'up', 'text'])

    // The section the screens show, drawn with a finger on the picture, from its
    // left edge: the app's menu stays away.
    app.commands.length = 0
    await phone.getByTestId('web-page-section-start').click()
    await expect(pad).toBeHidden()
    const across = (part: number) => picture.x + picture.width * part
    const downTo = (part: number) => picture.y + picture.height * part
    for (const [type, at] of [
      ['touchStart', [0.02, 0.2]],
      ['touchMove', [0.5, 0.5]],
      ['touchMove', [0.7, 0.8]],
      ['touchEnd', null],
    ] as const) {
      const touchPoints = at ? [{ x: across(at[0]), y: downTo(at[1]) }] : []
      await finger.send('Input.dispatchTouchEvent', { type, touchPoints })
    }
    expect(app.commands).toEqual([])
    await phone.getByTestId('web-page-section-use').click()
    await expect.poll(askedSections).toEqual([sectionOf(0.02, 0.2, 0.68, 0.6)])
    await expect(page.getByTestId('main-sidebar')).not.toBeInViewport()
    await expect(pad).toBeVisible()
    expect(await onScreens(request)).toBe('announcement')
    await phone.getByTestId('web-page-section-start').click()
    await phone.getByRole('button', { name: 'Whole page' }).click()
    await expect.poll(() => askedSections().at(-1)).toBeNull()

    // The bar's Stop is for what else is on the screens; the page has one of its own.
    const stopOther = page.getByTestId('web-page-stop-other')
    await expect(stopOther).toBeVisible()
    const hide = phone.getByRole('button', { name: 'Hide the web page' })
    await pressTwice(page, show)
    await expect(hide).toBeEnabled()
    expect(await onScreens(request)).toBe('web_page')
    await expect(stopOther).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Hide' })).toHaveCount(1)
    await pressTwice(page, hide)
    await expect(show).toBeEnabled()
    expect(await onScreens(request)).toBeNull()
  })

  test('a new page opens from the menu, and is there again after going back', async ({
    page,
    request,
  }) => {
    await showWelcome(request)
    await page.goto('/present')
    const menu = page.getByTestId('control-room-actions-menu')
    const entry = page.getByTestId('control-room-web-page')
    await menu.click()
    await expect(entry).toHaveText('New web page')
    await entry.click()
    const phone = page.getByTestId('web-page-phone')
    await expect(phone).toBeVisible()
    await expect.poll(openedPage).not.toBe('')
    const title = 'Psalms'
    app.report({ page: openedPage(), url: 'https://songs.test/', title })
    await expect(page.getByText(title, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^Back to/ }).click()
    await menu.click()
    await expect(entry).toHaveText(title)
    await entry.click()
    await expect(page.getByText(title, { exact: true })).toBeVisible()
    expect(app.commands.filter(({ type }) => type === 'open')).toHaveLength(1)
    expect(await onScreens(request)).toBe('announcement')
  })

  test('one tap silences the page, and a tap on the volume opens its slider', async ({
    page,
    request,
  }) => {
    await addWebPage(request)
    await page.goto(`/schedules/${programId}`)
    await rowOf(page).click()
    await page.getByTestId('web-page-show').tap()
    const opened = openedPage()
    await expect.poll(() => app.isHeard(opened)).toBe(true)
    const phone = page.getByTestId('web-page-phone')
    const figure = phone.getByRole('button', { name: /^Page volume/ })
    const slider = page.getByTestId('web-page-volume-slider')

    await phone.getByRole('button', { name: 'Turn its sound off' }).tap()
    await expect.poll(() => app.isHeard(opened)).toBe(false)
    await expect(figure).toHaveText('0%')
    await expect(slider).toHaveCount(0)
    await phone.getByRole('button', { name: 'Turn its sound on' }).tap()
    await expect.poll(() => app.isHeard(opened)).toBe(true)
    await expect(figure).toHaveText('100%')

    await figure.tap()
    await slider.tap()
    await expect.poll(() => app.volumeOf(opened)).toBe(50)
    await expect(figure).toHaveText('50%')

    // The tap that puts it away does nothing to the page, wherever it lands;
    // on a button of the app's it is a press all the same.
    app.commands.length = 0
    const tapAt = async (target: Locator) => {
      const { x, y } = await centreOf(target)
      await page.touchscreen.tap(x, y)
      await expect(slider).toHaveCount(0)
    }
    for (const place of ['web-page-stage', 'web-page-touchpad']) {
      await tapAt(phone.getByTestId(place))
      await figure.tap()
      await expect(slider).toBeVisible()
    }
    await tapAt(phone.getByTestId('web-page-sound'))
    await expect.poll(() => app.isHeard(opened)).toBe(false)
    await figure.tap()
    await expect(slider).toBeVisible()
    await tapAt(phone.getByTestId('web-page-hide'))
    await expect.poll(() => onScreens(request)).toBeNull()
    expect(app.inputsOf(opened)).toEqual([])
  })

  test('with a keyboard the volume opens and moves, and the page stays on the screens', async ({
    page,
    request,
  }) => {
    await addWebPage(request)
    await page.goto(`/schedules/${programId}`)
    await rowOf(page).click()
    await page.getByTestId('web-page-show').tap()
    await expect.poll(() => onScreens(request)).toBe('web_page')
    const slider = page.getByTestId('web-page-volume-slider')

    await page.getByRole('button', { name: /^Page volume/ }).focus()
    await page.keyboard.press('Enter')
    await expect(slider).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(slider).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => app.volumeOf(openedPage())).toBe(95)
    expect(await onScreens(request)).toBe('web_page')
  })

  test('on its side, the volume opens where it can be seen', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: size.height, height: size.width })
    await addWebPage(request)
    await page.goto(`/schedules/${programId}`)
    await rowOf(page).click()
    await page.getByTestId('web-page-show').tap()
    await expect.poll(() => onScreens(request)).toBe('web_page')
    await page.getByRole('button', { name: /^Page volume/ }).tap()
    const slider = page.getByTestId('web-page-volume-slider')
    await expect(slider).toBeVisible()
    await expect(slider).toBeInViewport({ ratio: 1 })
  })
})

/** The page the app was last told anything of. */
const openedOn = (shell: FakeWebPageApp) => shell.commands.at(-1)?.page ?? ''

/** As close as a click's whole pixels allow. */
const near = (value: number) => ({
  asymmetricMatch: (seen: unknown) =>
    typeof seen === 'number' && Math.abs(seen - value) < 0.01,
})
