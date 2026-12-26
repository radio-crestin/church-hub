import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { signedInUser } from './helpers/signed-in-user'

/**
 * The preview's screen list edits a screen over the page (CH-376): each row's
 * pencil opens the full editor on what that screen shows now — its theme and
 * the slide's type — and nothing else. The page and the live slide stay as
 * they were, and unsaved changes are asked about.
 */

interface ScreenSummary {
  id: number
  name: string
  type: string
  templateId: number
  isPreviewScreen: boolean
}
interface ScreenDetail extends ScreenSummary {
  contentConfigs: Record<string, { clockEnabled?: boolean }>
}
interface Template {
  id: number
  name: string
  bundledKey: string | null
  layouts: Record<string, { clockEnabled?: boolean }>
}

const CLOCK = /\d{1,2}:\d{2}/

async function data<T>(response: Promise<APIResponse>): Promise<T> {
  const answered = await response
  expect(answered.ok(), `${answered.url()} ${answered.status()}`).toBeTruthy()
  return (await answered.json()).data as T
}

const getScreen = (request: APIRequestContext, id: number) =>
  data<ScreenDetail>(request.get(`/api/screens/${id}`))

const getTemplate = (request: APIRequestContext, id: number) =>
  data<Template>(request.get(`/api/slide-templates/${id}`))

const saveScreen = (request: APIRequestContext, input: object) =>
  data<ScreenSummary>(request.post('/api/screens', { data: input }))

/** What is live: its slide, whether it is hidden, the theme it carries. */
async function live(request: APIRequestContext) {
  const state = await data<{
    isHidden: boolean
    temporaryContent: {
      data: { currentSlideIndex?: number; templateId?: number | null }
    } | null
  }>(request.get('/api/presentation/state'))
  return {
    isHidden: state.isHidden,
    slide: state.temporaryContent?.data.currentSlideIndex,
    templateId: state.temporaryContent?.data.templateId ?? null,
  }
}

async function presentVerse(request: APIRequestContext, extra: object = {}) {
  const response = await request.post('/api/presentation/temporary-bible', {
    data: {
      verseId: 1,
      reference: 'Ioan 3:16 - E2E',
      text: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
      translationAbbreviation: 'E2E',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: 15,
      ...extra,
    },
  })
  expect(response.ok()).toBeTruthy()
}

/** Text drawn on a screen; its hidden measuring copies don't count. */
const seen = (display: Page | Locator, text: string | RegExp) =>
  display.getByText(text).filter({ visible: true }).first()

const modal = (page: Page) => page.getByTestId('quick-screen-edit')
const picker = (page: Page) => page.getByTestId('preview-screen-picker').first()

async function openQuickEdit(page: Page, screenId: number) {
  await picker(page).click()
  await page.getByTestId(`preview-screen-edit-${screenId}`).click()
  await expect(modal(page).getByTestId('screen-editor-canvas')).toBeVisible()
}

const clockSwitch = (page: Page) =>
  modal(page).getByTestId('screen-editor-clock-enabled')

test.describe('Editing a screen from the preview', () => {
  let chosenBefore: ScreenSummary | undefined
  let screen: ScreenSummary
  let other: ScreenSummary
  let song: { id: number }
  const madeTemplates: number[] = []

  test.beforeEach(async ({ request }) => {
    const screens = await data<ScreenSummary[]>(request.get('/api/screens'))
    chosenBefore = screens.find((s) => s.isPreviewScreen)
    const uniq = Date.now()
    const builtIn = (
      await data<Template[]>(request.get('/api/slide-templates'))
    ).find((t) => t.bundledKey && !t.layouts.song?.clockEnabled) as Template
    // Both on one built-in theme, which shows no clock on songs.
    screen = await saveScreen(request, {
      name: `E2E Quick ${uniq}`,
      type: 'primary',
      isPreviewScreen: true,
      templateId: builtIn.id,
    })
    other = await saveScreen(request, {
      name: `E2E Other ${uniq}`,
      type: 'primary',
      templateId: builtIn.id,
    })
    song = await data(
      request.post('/api/songs', {
        data: {
          title: `E2E Quick song ${uniq}`,
          slides: ['Unu', 'Doi', 'Trei'].map((content, sortOrder) => ({
            content,
            sortOrder,
          })),
        },
      }),
    )
    await data(
      request.post('/api/presentation/temporary-song', {
        data: { songId: song.id, slideIndex: 1 },
      }),
    )
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${song.id}`)
    const used = await Promise.all(
      [screen, other].map((each) => getScreen(request, each.id)),
    )
    for (const each of used) await request.delete(`/api/screens/${each.id}`)
    for (const id of [...used.map((s) => s.templateId), ...madeTemplates]) {
      await request.delete(`/api/slide-templates/${id}`)
    }
    madeTemplates.length = 0
    if (chosenBefore) {
      const { id, name, type } = chosenBefore
      await saveScreen(request, { id, name, type, isPreviewScreen: true })
    }
  })

  test('with a song live, a change reaches that screen only, and the page and the live slide stay as they were', async ({
    page,
    context,
    request,
  }) => {
    const bundled = await getTemplate(request, screen.templateId)
    expect(bundled.bundledKey).toBeTruthy()
    expect(other.templateId).toBe(bundled.id)

    const [display, otherDisplay] = [
      await context.newPage(),
      await context.newPage(),
    ]
    await display.goto(`/screen/${screen.id}`)
    await otherDisplay.goto(`/screen/${other.id}`)
    await expect(seen(display, 'Doi')).toBeVisible()
    await expect(seen(otherDisplay, 'Doi')).toBeVisible()
    const clockOn = (shown: Page) => seen(shown, CLOCK)

    await page.goto(`/songs/${song.id}`)
    const url = page.url()
    await openQuickEdit(page, screen.id)

    // The right screen, theme and slide type, and nothing else to pick.
    await expect(modal(page).getByRole('heading').first()).toHaveText(
      screen.name,
    )
    await expect(page.getByTestId('screen-editor-subtitle')).toHaveText(
      /· (Song|Cântare)$/,
    )
    await expect(modal(page).getByTestId('slide-type-strip')).toHaveCount(0)
    await expect(modal(page).getByRole('tab')).toHaveCount(0)
    await expect(
      modal(page).getByTestId('screen-editor-whole-screen-settings'),
    ).toHaveCount(0)
    // A built-in theme is copied for this screen: nobody else to warn about.
    await expect(page.getByTestId('shared-theme-notice')).toHaveCount(0)

    // The page's presenting keys stay out of it.
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', 'ArrowLeft']) {
      await page.keyboard.press(key)
    }

    // Unsaved, it already shows on this screen, and on no other.
    await clockSwitch(page).click()
    await expect(page.getByTestId('screen-editor-unsaved')).toBeVisible()
    await expect(clockOn(display)).toBeVisible()
    await expect(clockOn(otherDisplay)).toHaveCount(0)

    // The screen moves to its copy: however long that takes to load, the
    // editor stays open on it.
    let loadCopy = () => {}
    const copyMayLoad = new Promise<void>((resolve) => {
      loadCopy = resolve
    })
    await page.route(/\/api\/slide-templates\/\d+$/, async (route) => {
      const isCopy = !route.request().url().endsWith(`/${bundled.id}`)
      if (isCopy && route.request().method() === 'GET') await copyMayLoad
      await route.continue()
    })
    await page.getByTestId('screen-editor-save').click()
    await expect(page.getByTestId('screen-editor-saved')).toBeVisible()
    await expect(page.getByTestId('screen-editor-unsaved')).toHaveCount(0)
    loadCopy()
    await expect(page.getByTestId('screen-editor-subtitle')).toContainText(
      screen.name,
    )
    await expect(page.getByTestId('screen-editor-saved')).toBeVisible()
    const saved = await getScreen(request, screen.id)
    expect(saved.contentConfigs.song!.clockEnabled).toBe(true)
    expect(saved.templateId).not.toBe(bundled.id)
    expect((await getScreen(request, other.id)).templateId).toBe(bundled.id)
    expect(
      (await getTemplate(request, bundled.id)).layouts.song!.clockEnabled ??
        false,
    ).toBe(false)

    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    expect(page.url()).toBe(url)
    await expect(clockOn(display)).toBeVisible()
    await expect(clockOn(otherDisplay)).toHaveCount(0)
    expect(await live(request)).toMatchObject({ isHidden: false, slide: 1 })

    // The preview has the change too: the song page's leaves the clock out
    // (CH-377), the Control Room's shows it.
    const preview = page.getByTestId('live-preview')
    await expect(seen(preview, 'Doi')).toBeVisible()
    await expect(seen(preview, CLOCK)).toHaveCount(0)
    await page.goto('/present')
    await expect(seen(preview, CLOCK)).toBeVisible()
  })

  test('closing with unsaved changes asks first; discarding puts the screen back', async ({
    page,
    context,
    request,
  }) => {
    const display = await context.newPage()
    await display.goto(`/screen/${screen.id}`)
    await expect(seen(display, 'Doi')).toBeVisible()
    await page.goto(`/songs/${song.id}`)
    await openQuickEdit(page, screen.id)
    await clockSwitch(page).click()
    await expect(seen(display, CLOCK)).toBeVisible()

    const question = page.getByTestId('quick-screen-edit-discard')
    const [keep, discard] = [
      question.getByRole('button').nth(0),
      question.getByRole('button').nth(1),
    ]
    await page.keyboard.press('Escape')
    await expect(question).toBeVisible()
    await keep.click()
    await expect(question).toBeHidden()
    await expect(page.getByTestId('screen-editor-unsaved')).toBeVisible()

    // Escape answers the question only, however often it is pressed.
    for (let i = 0; i < 4; i++) await page.keyboard.press('Escape')
    await expect(question).toBeHidden()
    await expect(modal(page)).toBeVisible()

    await page.getByTestId('screen-editor-close').click()
    await discard.click()
    await expect(modal(page)).toHaveCount(0)
    await expect(seen(display, CLOCK)).toHaveCount(0)
    expect((await getScreen(request, screen.id)).templateId).toBe(
      screen.templateId,
    )
    expect(await live(request)).toMatchObject({ isHidden: false, slide: 1 })
  })

  test('on a phone the question shows its buttons whole, in Romanian too', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'ro')
    await page.goto('/present')
    await openQuickEdit(page, screen.id)
    await clockSwitch(page).click()
    await page.getByTestId('screen-editor-close').click()
    const question = page.getByTestId('quick-screen-edit-discard')
    await expect(question).toBeVisible()
    for (const name of ['Continuă editarea', 'Renunță la modificări']) {
      const cutBy = await question
        .getByRole('button', { name })
        .evaluate((button) => button.scrollHeight - button.clientHeight)
      expect(cutBy, name).toBe(0)
    }
    expect(
      await question.evaluate((dialog) => dialog.scrollWidth <= innerWidth),
    ).toBe(true)
    await question
      .getByRole('button', { name: 'Renunță la modificări' })
      .click()
    await expect(modal(page)).toHaveCount(0)
  })

  test('Escape right after a change asks too, however busy the page is', async ({
    page,
    context,
    request,
  }) => {
    // The page stays busy just after it sends the change to the screens: the
    // Escape waits, and is answered before anything else is drawn.
    await page.addInitScript(() => {
      const send = WebSocket.prototype.send
      let wasBusy = false
      WebSocket.prototype.send = function (message) {
        send.call(this, message)
        if (wasBusy || !String(message).includes('slide_template_preview')) {
          return
        }
        wasBusy = true
        const end = performance.now() + 400
        while (performance.now() < end);
      }
    })
    const display = await context.newPage()
    await display.goto(`/screen/${screen.id}`)
    await expect(seen(display, 'Doi')).toBeVisible()
    await page.goto(`/songs/${song.id}`)
    await openQuickEdit(page, screen.id)
    // Not Playwright's click: it returns only once the page is free again.
    await clockSwitch(page).evaluate((button: HTMLElement) => {
      setTimeout(() => button.click())
    })
    await expect(seen(display, CLOCK)).toBeVisible()
    await page.keyboard.press('Escape')

    const question = page.getByTestId('quick-screen-edit-discard')
    await expect(question).toBeVisible()
    await question.getByRole('button').nth(0).click()
    await expect(question).toBeHidden()
    await expect(page.getByTestId('screen-editor-unsaved')).toBeVisible()
    await expect(clockSwitch(page)).toBeChecked()
    await expect(seen(display, CLOCK)).toBeVisible()
    expect((await getScreen(request, screen.id)).templateId).toBe(
      screen.templateId,
    )
  })

  test('with a Bible verse live it opens on the verse, and says who shares the theme before anything changes', async ({
    page,
    request,
  }) => {
    const shared = await data<Template>(
      request.post('/api/slide-templates', {
        data: { name: `E2E Shared ${Date.now()}`, fromId: screen.templateId },
      }),
    )
    madeTemplates.push(shared.id)
    for (const { id, name, type } of [screen, other]) {
      await saveScreen(request, { id, name, type, templateId: shared.id })
    }
    await presentVerse(request)

    await page.goto('/bible')
    await openQuickEdit(page, screen.id)
    await expect(page.getByTestId('screen-editor-subtitle')).toHaveText(
      new RegExp(`^${shared.name} · (Bible verse|Verset biblic)$`),
    )
    const warning = page.getByTestId('shared-theme-notice')
    await expect(warning).toContainText(other.name)
    await expect(warning).not.toContainText(screen.name)

    const before = (await getTemplate(request, shared.id)).layouts.bible!
    await clockSwitch(page).click()
    await page.getByTestId('screen-editor-save').click()
    await expect(page.getByTestId('screen-editor-unsaved')).toHaveCount(0)
    const after = (await getTemplate(request, shared.id)).layouts
    expect(after.bible!.clockEnabled).toBe(!before.clockEnabled)
    await page.getByTestId('screen-editor-close').click()
    await expect(modal(page)).toHaveCount(0)
  })

  test("a presentation item's and a Bible topic's built-in theme is copied for them alone", async ({
    page,
    request,
  }) => {
    const { id, name, type } = screen
    await saveScreen(request, { id, name, type, followsPresentation: true })
    const templates = await data<Template[]>(
      request.get('/api/slide-templates'),
    )
    const bundled = templates.find(
      (each) => each.bundledKey && each.id !== screen.templateId,
    ) as Template
    const schedule = await data<{ id: number }>(
      request.post('/api/schedules', {
        data: { title: `E2E Quick program ${Date.now()}` },
      }),
    )
    const topic = (
      await data<{ id: number; templateId: number | null }[]>(
        request.get('/api/bible/topics'),
      )
    )[0]!
    try {
      const item = await data<{ id: number }>(
        request.post(`/api/schedules/${schedule.id}/items`, {
          data: { songId: song.id },
        }),
      )
      await data(
        request.put(`/api/schedules/${schedule.id}/items/${item.id}/template`, {
          data: { templateId: bundled.id },
        }),
      )
      await data(
        request.post('/api/presentation/temporary-song', {
          data: {
            songId: song.id,
            slideIndex: 1,
            scheduleId: schedule.id,
            scheduleItemIndex: 1,
          },
        }),
      )
      expect((await live(request)).templateId).toBe(bundled.id)

      const editLive = async (from: number, slideType: string) => {
        await openQuickEdit(page, screen.id)
        const was = (await getTemplate(request, from)).layouts[slideType]!
        await clockSwitch(page).click()
        await page.getByTestId('screen-editor-save').click()
        await expect(page.getByTestId('screen-editor-unsaved')).toHaveCount(0)
        await expect
          .poll(async () => (await live(request)).templateId)
          .not.toBe(from)
        const copyId = (await live(request)).templateId as number
        madeTemplates.push(copyId)
        const copy = await getTemplate(request, copyId)
        expect(copy.bundledKey).toBeNull()
        expect(copy.layouts[slideType]!.clockEnabled).toBe(!was.clockEnabled)
        // The built-in theme and the screen's own stay as they were.
        expect((await getTemplate(request, from)).layouts[slideType]).toEqual(
          was,
        )
        expect((await getScreen(request, screen.id)).templateId).toBe(
          screen.templateId,
        )
        await page.keyboard.press('Escape')
        await expect(modal(page)).toHaveCount(0)
      }

      await page.goto(`/songs/${song.id}`)
      await editLive(bundled.id, 'song')

      const passage = { book: 'JHN', chapter: 3, startVerse: 16, endVerse: 16 }
      await presentVerse(request, { topic: { topicId: topic.id, passage } })
      const topicTheme = (await live(request)).templateId as number
      expect(topicTheme).toBe(topic.templateId)
      await page.goto('/bible')
      await editLive(topicTheme, 'bible')
    } finally {
      await request.put(`/api/bible/topics/${topic.id}/template`, {
        data: { templateId: null },
      })
      await request.delete(`/api/schedules/${schedule.id}`)
    }
  })

  test('a single screen is edited from the same button, by keyboard and on a phone', async ({
    page,
    request,
  }) => {
    const only = (
      await data<ScreenSummary[]>(request.get('/api/screens'))
    ).filter((s) => s.id === screen.id)
    await page.route('**/api/screens', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      await route.fulfill({ json: { data: only } })
    })
    await page.goto('/present')
    await expect(picker(page)).toBeVisible({ timeout: 15000 })
    await picker(page).focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByTestId(`preview-screen-option-${screen.id}`),
    ).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(
      page.getByTestId(`preview-screen-edit-${screen.id}`),
    ).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(clockSwitch(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)

    const phone = { width: 390, height: 844 }
    await page.setViewportSize(phone)
    await page.goto('/present')
    await openQuickEdit(page, screen.id)
    expect(await modal(page).boundingBox()).toEqual({ x: 0, y: 0, ...phone })
    await clockSwitch(page).click()
    await expect(page.getByTestId('screen-editor-save')).toBeEnabled()
    const overflow = await modal(page).evaluate(
      (dialog) => dialog.scrollWidth - dialog.clientWidth,
    )
    expect(overflow).toBe(0)
  })

  test('someone who may not edit screens has no such button', async ({
    browser,
    baseURL,
    request,
  }) => {
    const token = await signedInUser(request, baseURL as string, [
      'songs.view',
      'displays.view',
      'programs.view',
      'control_room.view',
    ])
    const context = await browser.newContext({
      baseURL,
      storageState: undefined,
      extraHTTPHeaders: { Cookie: `user_auth=${token}` },
    })
    try {
      const page = await context.newPage()
      await page.goto(`/songs/${song.id}`)
      await expect(page.getByTestId('live-preview').first()).toBeVisible({
        timeout: 15000,
      })
      await expect(page.getByTestId('preview-screen-picker')).toHaveCount(0)
    } finally {
      await context.close()
    }
  })
})
