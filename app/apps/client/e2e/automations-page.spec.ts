import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import {
  clearMixerAutomations,
  pauseAutomations,
  readAutomation,
  saveMixerAutomation,
  switchAutomation,
  type TestAutomation,
} from './helpers/automations'
import { holdSockets } from './helpers/hold-sockets'
import { createScene, selectScene } from './helpers/livestream-scenes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Automations page, as someone at church uses it on the practice mixer:
 * it is in the menu where Mixer's Service view was, lists what Church Hub does
 * by itself in plain sentences with a switch, makes a mixer automation without
 * a technical word, tries it before it is saved, undoes what one did, pauses
 * them all, and says a contradiction on both. On a phone too. What the engine
 * does is in the automations-*.api specs.
 */

type Request = APIRequestContext

const STAMP = Date.now()
const SERMON = `E2E Sermon ${STAMP}`
const SONGS = `E2E Songs ${STAMP}`
/** The demo band's voices: Lead Vox, BV 1, BV 2. */
const LEAD = 13
const BV1 = 14
const BV2 = 15

const PHONE = { width: 390, height: 844 }

const channel = (number: number) => ({ kind: 'channel', number })
const on = (number: number, value: boolean) => ({
  target: channel(number),
  param: 'on',
  value,
})
const during = (...scenes: string[]) => ({ kind: 'scene', scenes }) as const

const createdScenes: number[] = []
const createdUsers: number[] = []

/** Which of the voices are on, on the mixer itself. */
async function voices(request: Request): Promise<boolean[]> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as {
    channels: { on: boolean }[]
  }
  return [LEAD, BV1, BV2].map((n) => channels[n - 1]?.on === true)
}

const expectVoices = (request: Request, expected: boolean[]) =>
  expect.poll(() => voices(request)).toEqual(expected)

const save = (request: Request, automation: TestAutomation) =>
  saveMixerAutomation(request, automation)

async function openAutomations(page: Page) {
  await page.goto('/automations')
  await expect(page.getByTestId('automations-mixer')).toBeVisible({
    timeout: 15_000,
  })
}

const rowOf = (page: Page, id: number) =>
  page.getByTestId(`automation-mixer:${id}`)
const switchOf = (page: Page, id: number) =>
  page.getByTestId(`automation-switch-mixer:${id}`)
const wordsOf = (page: Page) => page.getByTestId('automation-words')

/** A browser signed in as a new user with only these permissions. */
async function pageAs(
  browser: Browser,
  page: Page,
  request: Request,
  permissions: string[],
): Promise<Page> {
  const created = await request.post('/api/users', {
    data: { name: `E2E Automations ${Date.now()}`, permissions },
  })
  expect(created.ok()).toBe(true)
  const { token, user } = (await created.json()).data
  createdUsers.push(user.id)
  const state = await page.context().storageState()
  const context = await browser.newContext({
    storageState: {
      ...state,
      cookies: state.cookies.map((cookie) =>
        cookie.name === 'user_auth' ? { ...cookie, value: token } : cookie,
      ),
    },
  })
  const theirs = await context.newPage()
  await setAppLanguage(theirs, 'en')
  return theirs
}

test.describe.configure({ mode: 'serial' })

test.describe('The Automations page', () => {
  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
    for (const name of [SERMON, SONGS]) {
      createdScenes.push(await createScene(request, name))
    }
  })

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await clearMixerAutomations(request)
    await selectScene(request, SONGS)
    const set = await request.post('/api/mixing/apply', {
      data: { changes: [on(LEAD, true), on(BV1, true), on(BV2, false)] },
    })
    expect(set.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await clearMixerAutomations(request)
    await request.post('/api/mixing/disconnect')
    for (const id of createdScenes) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test("is in the menu, and an old link to Mixer's Service view opens it", async ({
    page,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-link-automations').click()
    await expect(page).toHaveURL(/\/automations/)
    await expect(page.getByTestId('automations')).toBeVisible()
    for (const type of ['mixer', 'screens', 'background']) {
      await expect(page.getByTestId(`automations-${type}`)).toBeVisible()
    }
    // Each says what it does in one sentence, with a switch that names it.
    await expect(
      page
        .getByTestId('automations-screens')
        .getByRole('switch', { name: /When you choose a verse/ }),
    ).toBeVisible()

    await page.goto('/mixing?view=service')
    await expect(page).toHaveURL(/\/automations/)
    await expect(page.getByTestId('automations')).toBeVisible()
  })

  test('a mixer automation is made in plain words, saved off, turned on, and what it did is undone', async ({
    page,
    request,
  }) => {
    await openAutomations(page)
    await page.getByTestId('automation-new').click()

    await test.step('when a scene comes on, change two voices', async () => {
      await page.getByTestId('automation-when-scene').click()
      await page.getByTestId(`automation-scene-${SERMON}`).click()
      await page.getByTestId('automation-do-mixer').click()
      await expect(page.getByTestId('automation-save-on')).toBeDisabled()
      await page.getByTestId(`automation-mute-channel:${LEAD}-mute`).click()
      await page.getByTestId(`automation-mute-channel:${BV2}-on`).click()
      await expect(wordsOf(page)).toHaveText(
        `When the scene ${SERMON} comes on, mute Lead Vox, and unmute BV 2.`,
      )
    })

    await test.step('what would change shows, and nothing moved', async () => {
      const rows = page.getByTestId('automation-preview').getByRole('listitem')
      await expect(rows).toHaveCount(2)
      await expect(rows.filter({ hasText: 'Lead Vox' })).toContainText(/Muted$/)
      await expect(rows.filter({ hasText: 'BV 2' })).toContainText(/On$/)
      expect(await voices(request)).toEqual([true, true, false])
    })

    await page.getByTestId('automation-save-off').click()
    const row = page
      .getByTestId('automations-mixer')
      .getByRole('listitem')
      .filter({ hasText: SERMON })
    await expect(row).toContainText('Off')
    const toggle = row.getByRole('switch')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')

    await test.step('off, its scene changes nothing; on, it does', async () => {
      await selectScene(request, SERMON)
      await selectScene(request, SONGS)
      expect(await voices(request)).toEqual([true, true, false])
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await selectScene(request, SERMON)
      await expectVoices(request, [false, true, true])
    })

    await test.step('the history says it, and Undo puts the voices back', async () => {
      const run = page.getByTestId('automation-run').first()
      await expect(run).toContainText(`${SERMON} came on.`)
      await expect(run).toContainText('Muted Lead Vox.')
      await run.getByRole('button', { name: /^Undo/ }).click()
      await expect(run).toContainText('Undone')
      await expectVoices(request, [true, true, false])
    })
  })

  test('a row shows the button that opens it, right of its switch; its words open it too, the switch never does', async ({
    page,
    request,
  }) => {
    const id = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, false)],
      enabled: false,
    })
    await openAutomations(page)
    const row = rowOf(page, id)
    const open = row.getByRole('link', { name: /^Open: When the scene/ })
    await expect(open.getByText('Open', { exact: true })).toBeVisible()
    const openBox = (await open.boundingBox())!
    const switchBox = (await switchOf(page, id).boundingBox())!
    expect(switchBox.x + switchBox.width).toBeLessThan(openBox.x)

    await switchOf(page, id).click()
    await expect(switchOf(page, id)).toHaveAttribute('aria-checked', 'true')
    // Beside the switch, a near miss does nothing.
    await page.mouse.click(switchBox.x - 6, switchBox.y + switchBox.height / 2)
    await expect(page.getByTestId('automations-mixer')).toBeVisible()
    await expect(page).toHaveURL(/\/automations$/)

    const editor = page.getByTestId('automation-editor')
    await open.click()
    await expect(editor).toBeVisible()
    await page.goBack()
    await expect(editor).toHaveCount(0)
    const rowBox = (await row.boundingBox())!
    await page.mouse.click(rowBox.x + 40, rowBox.y + rowBox.height / 2)
    await expect(editor).toBeVisible()
  })

  test('a try is heard, says how long it lasts, and is put back at a press; then it changes and is deleted', async ({
    page,
    request,
  }) => {
    const id = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, false)],
      enabled: false,
    })
    await openAutomations(page)
    await rowOf(page, id).getByRole('link').click()

    const attempt = page.getByTestId('automation-try')
    await expect(attempt).toHaveText('Try it for 30 seconds')
    const wouldChange = page.getByRole('heading', {
      name: 'What would change now',
    })
    await expect(wouldChange).toBeVisible()
    await attempt.click()
    await expect(attempt).toHaveText(/^Put everything back \(\d+ s\)$/)
    await expectVoices(request, [false, true, false])
    await expect(wouldChange).toHaveCount(0)
    await attempt.click()
    await expect(attempt).toHaveText('Try it for 30 seconds')
    await expect(wouldChange).toBeVisible()
    await expectVoices(request, [true, true, false])

    // Changed: one more voice and one more scene; it was off, and stays off.
    await page.getByTestId(`automation-mute-channel:${BV1}-mute`).click()
    await page.getByTestId(`automation-scene-${SONGS}`).click()
    await page.getByTestId('automation-save-off').click()
    await expect(rowOf(page, id)).toContainText('mute Lead Vox and BV 1')
    await expect(rowOf(page, id)).toContainText(SONGS)
    expect(await readAutomation(request, `mixer:${id}`)).toMatchObject({
      enabled: false,
    })
    expect(await voices(request)).toEqual([true, true, false])

    await rowOf(page, id).getByRole('link').click()
    await page.getByTestId('automation-delete').click()
    await page
      .getByTestId('automation-delete-confirm')
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(page.getByTestId('automations-mixer')).toBeVisible()
    await expect(rowOf(page, id)).toHaveCount(0)
  })

  test('two that contradict each other both say it, and one button pauses them all', async ({
    page,
    request,
  }) => {
    const mutes = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, false)],
    })
    const opens = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, true)],
    })
    await openAutomations(page)
    for (const id of [mutes, opens]) {
      await expect(
        rowOf(page, id).getByTestId('automation-problem'),
      ).toContainText('Contradicts another automation')
    }

    const pause = page.getByTestId('automations-pause')
    await expect(pause).toHaveText('Pause all')
    await pause.click()
    await expect(page.getByTestId('automations-paused')).toBeVisible()
    await expect(rowOf(page, mutes)).toContainText('Paused')
    // A pause isn't a switch: each stays on, for when they go on.
    await expect(switchOf(page, mutes)).toHaveAttribute('aria-checked', 'true')
    await expect(pause).toHaveText('Resume')
    await pause.click()
    await expect(page.getByTestId('automations-paused')).toHaveCount(0)
  })

  test('one switched off elsewhere just as the page opens shows as off', async ({
    page,
    request,
  }) => {
    const id = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, false)],
    })
    // The page reads the list, and listens for changes only later.
    const sockets = await holdSockets(page)
    await openAutomations(page)
    await expect(switchOf(page, id)).toHaveAttribute('aria-checked', 'true')
    // A read still on its way would bring the change by itself.
    await page.waitForLoadState('networkidle')
    await switchAutomation(request, `mixer:${id}`, false)
    await expect(switchOf(page, id)).toHaveAttribute('aria-checked', 'true')
    sockets.release()
    await expect(switchOf(page, id)).toHaveAttribute('aria-checked', 'false')
  })

  test('who may only look sees them with their switches off limits, and nothing to make or pause', async ({
    browser,
    page,
    request,
  }) => {
    const id = await save(request, {
      trigger: during(SERMON),
      values: [on(LEAD, false)],
    })
    const theirs = await pageAs(browser, page, request, [
      'songs.view',
      'mixing.view',
    ])
    await openAutomations(theirs)
    await expect(switchOf(theirs, id)).toBeDisabled()
    await expect(theirs.getByTestId('automation-new')).toHaveCount(0)
    await expect(theirs.getByTestId('automations-pause')).toHaveCount(0)
    await rowOf(theirs, id).getByRole('link').click()
    await expect(theirs.getByTestId('automation-editor')).toContainText(
      'You can look, but your account can’t change this automation.',
    )
    for (const button of ['save', 'save-on', 'save-off', 'delete', 'try']) {
      await expect(theirs.getByTestId(`automation-${button}`)).toHaveCount(0)
    }
    await theirs.context().close()

    const singer = await pageAs(browser, page, request, ['songs.view'])
    await singer.goto('/songs')
    await expect(singer.getByTestId('sidebar-link-songs')).toBeVisible()
    await expect(singer.getByTestId('sidebar-link-automations')).toHaveCount(0)
    await singer.goto('/automations')
    await expect(singer.getByTestId('automations')).toHaveCount(0)
    await singer.context().close()
  })

  test("a presentation's own settings say when Automations holds it back, with the way there", async ({
    page,
    request,
  }) => {
    const res = await request.post('/api/schedules', {
      data: {
        title: `E2E Welcome ${STAMP}`,
        automation: { startOnAppStart: true },
      },
    })
    expect(res.ok()).toBe(true)
    const { id } = (await res.json()).data as { id: number }
    try {
      await page.goto(`/schedules/${id}`)
      await expect(page.getByTestId('schedule-run-button')).toBeVisible({
        timeout: 15_000,
      })
      if (
        (await page.getByTestId('schedule-automation-section').count()) === 0
      ) {
        await selectAction(
          page,
          'schedule-presenter-actions-menu',
          'schedule-automation-action',
        )
      }
      const section = page.getByTestId('schedule-automation-section')
      await expect(section).toBeVisible()
      await expect(section.getByTestId('automation-held-back')).toHaveCount(0)

      await switchAutomation(request, `presentation:appStart:${id}`, false)
      const hint = section.getByTestId('automation-held-back')
      await expect(hint).toContainText('Off in Automations')
      await switchAutomation(request, `presentation:appStart:${id}`, true)
      await expect(hint).toHaveCount(0)
      await pauseAutomations(request, ['presentations'], true)
      await expect(hint).toContainText('Paused in Automations')
      await hint.getByRole('link').click()
      await expect(page.getByTestId('automations-presentations')).toBeVisible()
    } finally {
      await pauseAutomations(request, ['presentations'], false)
      await request.delete(`/api/schedules/${id}`)
    }
  })

  test.describe('on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true })

    test('one is made with a thumb, and what they did has its own tab', async ({
      page,
      request,
    }) => {
      const fits = () =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        )
      await openAutomations(page)
      expect(await fits()).toBe(true)
      await expect(page.getByTestId('automation-runs')).toBeHidden()

      await page.getByTestId('automation-new').tap()
      await page.getByTestId('automation-when-scene').tap()
      await page.getByTestId(`automation-scene-${SERMON}`).tap()
      await page.getByTestId('automation-do-mixer').tap()
      const mute = page.getByTestId(`automation-mute-channel:${LEAD}-mute`)
      expect((await mute.boundingBox())?.height).toBeGreaterThanOrEqual(40)
      await mute.tap()
      expect(await fits()).toBe(true)
      // Save stays at the thumb, however long the list of channels is.
      const saveOn = page.getByTestId('automation-save-on')
      await expect(saveOn).toBeInViewport()
      await saveOn.tap()
      const row = page
        .getByTestId('automations-mixer')
        .getByRole('listitem')
        .filter({ hasText: SERMON })
      await expect(row).toBeVisible()
      const open = await row.getByRole('link', { name: /^Open/ }).boundingBox()
      expect(open?.width).toBeGreaterThanOrEqual(44)
      expect(open?.height).toBeGreaterThanOrEqual(44)

      await selectScene(request, SERMON)
      await expectVoices(request, [false, true, false])
      await page.getByTestId('automations-tab-did').tap()
      await expect(page).toHaveURL(/tab=did/)
      await expect(page.getByTestId('automations-mixer')).toBeHidden()
      const run = page.getByTestId('automation-run').first()
      await expect(run).toContainText('Muted Lead Vox.')
      await run.getByRole('button', { name: /^Undo/ }).tap()
      await expectVoices(request, [true, true, false])
      expect(await fits()).toBe(true)
    })
  })
})
