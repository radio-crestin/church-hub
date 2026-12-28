import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  type BrowserContextOptions,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { countdownConfig, turnCountdown } from './helpers/countdown'
import { ExtraServer } from './helpers/extra-server'
import type { InterruptedSlide } from '../../server/src/service/interrupted-slide/types'
import type { PresentationState } from '../../server/src/service/presentation/types'

/**
 * T-406: Church Hub stopping in the middle of a service (a crash, the power,
 * an update) offers the slide that was on the screens, and one press puts it
 * back. Nothing goes up by itself, and nothing old is offered: not after a
 * normal quit, a dismissal, another slide, or hours.
 */

const JOHN_3_16 = {
  verseId: 9100,
  reference: 'Ioan 3:16',
  text: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
  translationAbbreviation: 'VDC',
  bookName: 'Ioan',
  translationId: 1,
  bookId: 43,
  bookCode: 'JHN',
  chapter: 3,
  currentVerseIndex: 15,
}
const SONG = {
  // Longer than the room for it in the sidebar and on a phone.
  title: 'E2E Crash Song with a rather long title of its own',
  slides: ['First', 'Second', 'Third'],
}
const PROGRAM = 'E2E Crash Program'

test.describe
  .serial('The slide on the screens when Church Hub stopped', () => {
    test.setTimeout(300_000)

    const server = new ExtraServer()
    let api: APIRequestContext
    let songId: number
    let programId: number

    async function post<T>(path: string, data: object = {}): Promise<T> {
      const response = await api.post(path, { data })
      expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
      return (await response.json()).data
    }

    async function read<T>(path: string): Promise<T> {
      const response = await api.get(path)
      expect(response.ok()).toBe(true)
      return (await response.json()).data
    }

    const live = () => read<PresentationState>('/api/presentation/state')
    const offer = () =>
      read<InterruptedSlide | null>('/api/presentation/interrupted')
    const resume = () => api.post('/api/presentation/interrupted/resume')
    const showSong = (slideIndex: number) =>
      post('/api/presentation/temporary-song', { songId, slideIndex })
    const showStep = (index: number) =>
      post(`/api/schedules/${programId}/steps/${index}/present`)

    async function crash() {
      await server.crash()
      await server.start()
    }

    /** The app's page, on a server that has just come back. */
    async function openApp(page: Page, path = '/settings') {
      await page.context().addCookies((await api.storageState()).cookies)
      await setAppLanguage(page, 'en')
      await page.goto(`${server.baseURL}${path}`)
    }

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await server.start()
      api = await server.adminRequest()
      const slides = SONG.slides.map((text, sortOrder) => ({
        content: `<p>${text}</p>`,
        sortOrder,
      }))
      const song = { title: SONG.title, slides }
      songId = (await post<{ id: number }>('/api/songs', song)).id

      const schedule = { title: PROGRAM }
      programId = (await post<{ id: number }>('/api/schedules', schedule)).id
      const deck = ['a', 'b'].map((id) => ({ id, kind: 'blank', elements: [] }))
      for (const item of [
        { slideType: 'announcement', slideContent: '<p>Welcome</p>' },
        { songId },
        { slides: { slides: deck } },
      ])
        await post(`/api/schedules/${programId}/items`, item)
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('a song: the offer names the slide on every open page, one press puts it back and opens the song, which goes on from there', async ({
      page,
      context,
    }) => {
      await showSong(1)
      const before = await live()
      await crash()

      // Nothing by itself: the screens are empty until someone presses.
      expect((await live()).temporaryContent).toBeNull()

      await openApp(page)
      const offered = page.getByTestId('interrupted-slide')
      await expect(page.getByTestId('interrupted-slide-name')).toHaveText(
        SONG.title,
      )
      await expect(offered).toContainText('slide 2 of 3')
      await expect(page.getByTestId('interrupted-slide-picture')).toContainText(
        'Second',
      )
      const other = await context.newPage()
      await openApp(other, '/schedules')
      await expect(other.getByTestId('interrupted-slide')).toBeVisible()
      expect((await live()).temporaryContent).toBeNull()

      await page.getByTestId('interrupted-slide-resume').click()
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
      await expect(offered).toHaveCount(0)
      await expect(other.getByTestId('interrupted-slide')).toBeHidden()
      const back = await live()
      expect(back).toMatchObject({ isPresenting: true, isHidden: false })
      expect(back.temporaryContent).toEqual(before.temporaryContent)

      await page.keyboard.press('ArrowRight')
      await expect
        .poll(async () => (await live()).temporaryContent?.data)
        .toMatchObject({ songId, currentSlideIndex: 2 })
      expect((await resume()).status()).toBe(404)
    })

    test('the offer stands where the projector is shown, once on every page, and moves nothing on it', async ({
      browser,
    }) => {
      await showSong(1)
      await crash()
      /** A window signed in, and already asked about usage data (its question would cover the page's corner). */
      const openWindow = async (options: BrowserContextOptions) => {
        const storageState = await api.storageState()
        const context = await browser.newContext({ storageState, ...options })
        return context.newPage()
      }
      let page = await openWindow({ viewport: { width: 1440, height: 900 } })
      const song = `/songs/${songId}`
      const program = `/schedules/${programId}`
      const offer = () =>
        page.getByTestId('interrupted-slide').filter({ visible: true })
      const preview = () => page.getByTestId('live-preview')
      const sidebar = () => page.getByTestId('main-sidebar')
      const pageArea = () => page.locator('[data-page-area]')
      const box = async (of: Locator) => (await of.boundingBox())!

      /**
       * The one offer lies wholly in `place`, says which slide it is without
       * cutting it off, and its button can be pressed, clear of the cross.
       */
      async function expectIn(place: Locator) {
        const offered = offer()
        await expect(async () => {
          await expect(offered).toHaveCount(1)
          const inner = await box(offered)
          const outer = await box(place)
          expect(inner.x).toBeGreaterThanOrEqual(outer.x)
          expect(inner.y).toBeGreaterThanOrEqual(outer.y)
          expect(inner.x + inner.width).toBeLessThanOrEqual(
            outer.x + outer.width,
          )
          expect(inner.y + inner.height).toBeLessThanOrEqual(
            outer.y + outer.height,
          )
        }).toPass()
        const cutOff = await offered
          .getByText('slide 2 of 3')
          .evaluate((which) => which.scrollWidth - which.clientWidth)
        expect(cutOff).toBeLessThanOrEqual(0)
        const resume = offered.getByTestId('interrupted-slide-resume')
        await resume.click({ trial: true })
        const button = await box(resume)
        const cross = await box(
          offered.getByTestId('interrupted-slide-dismiss'),
        )
        const isClear =
          cross.y + cross.height <= button.y ||
          cross.y >= button.y + button.height ||
          cross.x >= button.x + button.width
        expect(isClear, 'the cross lies over the button').toBe(true)
      }

      for (const { width, height, isTablet } of [
        { width: 1024, height: 768, isTablet: true },
        { width: 820, height: 1180, isTablet: true },
        { width: 1100, height: 720 },
        { width: 1440, height: 900 },
      ]) {
        await test.step(`a ${width} px window`, async () => {
          await page.context().close()
          page = await openWindow({
            viewport: { width, height },
            hasTouch: isTablet,
          })
          for (const path of ['/present', song, program]) {
            await openApp(page, path)
            await expectIn(preview())
          }
          await openApp(page)
          await expectIn(sidebar())
          const toggle = page.getByTestId('sidebar-collapse-toggle')
          await toggle.click()
          await expect
            .poll(async () => (await box(sidebar())).width)
            .toBeLessThan(100)
          await expectIn(sidebar())
          await toggle.click()
        })
      }

      await test.step('from page to page and back', async () => {
        for (const to of ['/present', '/settings', '/present']) {
          await page
            .locator(`[data-testid=main-sidebar] a[href^="${to}"]`)
            .click()
          await expect(page).toHaveURL(new RegExp(to))
          await expectIn(to === '/present' ? preview() : sidebar())
        }
      })

      await test.step('a phone held sideways: the pages in the sidebar keep their room', async () => {
        await page.context().close()
        page = await openWindow({
          viewport: { width: 844, height: 390 },
          hasTouch: true,
        })
        await openApp(page)
        const toggle = page.getByTestId('sidebar-collapse-toggle')
        const checkRoom = async () => {
          await offer()
            .getByTestId('interrupted-slide-resume')
            .click({ trial: true })
          await expect(
            offer().getByTestId('interrupted-slide-picture'),
          ).toBeVisible()
          const link = page.getByTestId('sidebar-link-songs')
          await link.click({ trial: true })
          const row = await box(link)
          const feedback = await box(page.getByTestId('sidebar-feedback'))
          expect(row.y + row.height).toBeLessThanOrEqual(feedback.y)
          const last = await box(toggle)
          expect(last.y + last.height).toBeLessThanOrEqual(390)
        }
        await checkRoom()
        await toggle.click()
        await expect
          .poll(async () => (await box(sidebar())).width)
          .toBeLessThan(100)
        await checkRoom()
      })

      await test.step('a phone: above the tabs', async () => {
        await page.context().close()
        page = await openWindow({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
        })
        for (const path of ['/present', song, program, '/settings']) {
          await openApp(page, path)
          await expectIn(page.locator('main'))
          const { y, height } = await box(offer())
          const tabs = await box(page.getByTestId('mobile-tab-bar'))
          expect(y + height).toBeLessThanOrEqual(tabs.y)
          expect((await box(pageArea())).y).toBeLessThan(y)
        }
      })

      await test.step('gone, it leaves the page where it was', async () => {
        for (const [width, height] of [
          [390, 844],
          [1440, 900],
        ]) {
          await page.setViewportSize({ width, height })
          await showSong(1)
          await crash()
          await openApp(page)
          await expect(offer()).toHaveCount(1)
          const { x, y } = await box(pageArea())
          await offer().getByTestId('interrupted-slide-dismiss').click()
          await expect(offer()).toHaveCount(0)
          expect(await box(pageArea())).toMatchObject({ x, y })
        }
      })
      await page.context().close()
    })

    test('a hasty second press on it does nothing: the same slide stays up', async ({
      page,
    }) => {
      for (const [width, path] of [
        [390, '/present'],
        [1280, '/settings'],
      ] as const) {
        await test.step(`${path}, ${width} px wide`, async () => {
          await page.setViewportSize({ width, height: 800 })
          await showSong(1)
          await crash()
          await openApp(page, path)
          const resume = page
            .getByTestId('interrupted-slide-resume')
            .filter({ visible: true })
          // The start-up screen is gone from over it.
          await resume.click({ trial: true })
          // Again on every frame, whatever has come under the finger, until
          // 300 ms after the offer left: a second press may land at any of them.
          await resume.evaluate(
            (button) =>
              new Promise<void>((resolve) => {
                const { x, y, width, height } = button.getBoundingClientRect()
                const at = [x + width / 2, y + height / 2] as const
                let goneAt = Number.POSITIVE_INFINITY
                const press = () => {
                  if (!button.isConnected)
                    goneAt = Math.min(goneAt, performance.now())
                  if (performance.now() - goneAt > 300) return resolve()
                  document
                    .elementFromPoint(...at)
                    ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                  requestAnimationFrame(press)
                }
                press()
              }),
          )
          await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
          await page.keyboard.press('ArrowRight')
          await expect
            .poll(async () => (await live()).temporaryContent?.data)
            .toMatchObject({ currentSlideIndex: 2 })
          // What the sidebar has there once the offer is gone.
          await expect(page.getByTestId('feedback-canvas')).toHaveCount(0)
        })
      }
    })

    test('a page whose preview is hidden still has the offer, once', async ({
      page,
    }) => {
      await showSong(1)
      await crash()
      /** The offers a person sees: those whose button is under its own middle. */
      const pressable = () =>
        page.getByTestId('interrupted-slide').evaluateAll(
          (offers) =>
            offers.filter((offer) => {
              const { x, y, width, height } = offer
                .querySelector('[data-testid=interrupted-slide-resume]')!
                .getBoundingClientRect()
              const top = document.elementFromPoint(
                x + width / 2,
                y + height / 2,
              )
              return offer.contains(top)
            }).length,
        )
      const toggle = page.getByRole('button', { name: /^(Hide|Show) preview/ })
      for (const path of [
        '/bible',
        `/songs/${songId}`,
        `/schedules/${programId}`,
      ]) {
        await test.step(path, async () => {
          await openApp(page, path)
          await expect.poll(pressable).toBe(1)
          await toggle.click()
          await expect(page.getByTestId('live-preview')).not.toBeInViewport()
          await expect.poll(pressable).toBe(1)
          await toggle.click()
          await expect(page.getByTestId('live-preview')).toBeInViewport()
          await expect.poll(pressable).toBe(1)
        })
      }
    })

    test('a program step: it goes on with the next step, from its page', async ({
      page,
    }) => {
      // The song's last slide, after the announcement.
      await showStep(3)
      await crash()
      expect((await live()).temporaryContent).toBeNull()

      const url = `**/api/schedules/${programId}`
      const loaded = page.waitForResponse(url)
      await openApp(page)
      await expect(page.getByTestId('interrupted-slide')).toContainText(PROGRAM)
      // Loaded while the slide waits, so Next goes on however slow the server
      // is once it is back up: from here on it answers nothing about it.
      await (await loaded).finished()
      await page.route(url, () => {})
      await page.getByTestId('interrupted-slide-resume').click()
      await expect(page).toHaveURL(new RegExp(`/schedules/${programId}`))
      await page.keyboard.press('ArrowRight')
      await expect
        .poll(async () => (await live()).temporaryContent)
        .toMatchObject({ type: 'deck_slide', data: { scheduleItemIndex: 4 } })
    })

    test('a verse, a presentation slide, a hidden slide and a countdown come back as they were', async ({
      page,
    }) => {
      const slides = {
        verse: () => post('/api/presentation/temporary-bible', JOHN_3_16),
        presentation: () => showStep(5),
        hidden: async () => {
          await showStep(0)
          await post('/api/presentation/clear')
        },
        // To the same moment: the time the app was gone counts.
        countdown: async () => {
          await turnCountdown(api, true)
          await post('/api/countdown', { config: countdownConfig() })
        },
      }
      for (const [name, show] of Object.entries(slides)) {
        await test.step(name, async () => {
          await show()
          const { temporaryContent } = await live()
          expect(temporaryContent).not.toBeNull()
          await crash()
          expect((await live()).temporaryContent).toBeNull()
          expect((await offer())?.content).toEqual(temporaryContent)
          expect((await resume()).ok()).toBe(true)
          expect(await live()).toMatchObject({
            isPresenting: true,
            isHidden: false,
            temporaryContent,
          })
        })
      }

      await crash()
      await openApp(page)
      await expect(page.getByTestId('interrupted-slide-name')).toHaveText(
        'Countdown',
      )
    })

    test('an update’s restart and a second crash keep the offer; another slide ends it', async () => {
      await showSong(1)
      await server.stop('SIDECAR RESTART')
      await server.start()
      expect(await offer()).toMatchObject({ content: { type: 'song' } })
      await crash()
      expect(await offer()).toMatchObject({ content: { type: 'song' } })

      await post('/api/presentation/temporary-bible', JOHN_3_16)
      expect(await offer()).toBeNull()
      expect((await resume()).status()).toBe(404)
      expect((await live()).temporaryContent?.type).toBe('bible')
    })

    test('a program set to start with the app waits while a slide is offered, its own too; on a normal start it runs as before', async ({
      page,
    }) => {
      const startWithApp = (startOnAppStart: boolean) =>
        post('/api/schedules', {
          id: programId,
          title: PROGRAM,
          automation: { startOnAppStart },
        })
      await startWithApp(true)
      for (const show of [() => showSong(1), () => showStep(3)]) {
        await show()
        const { temporaryContent } = await live()
        await crash()
        await openApp(page)
        await expect(page.getByTestId('interrupted-slide')).toBeVisible()
        expect((await live()).temporaryContent).toBeNull()
        expect(await read('/api/schedules/automation')).toEqual({
          running: false,
        })
        expect((await offer())?.content).toEqual(temporaryContent)
      }

      await server.stop()
      await server.start()
      await expect
        .poll(async () => (await live()).temporaryContent?.data)
        .toMatchObject({ scheduleId: programId, scheduleItemIndex: 0 })
      expect(await offer()).toBeNull()
      await startWithApp(false)
      await post('/api/schedules/automation/stop')
    })

    test('nothing old: not after a normal quit, a dismissal or hours', async ({
      page,
    }) => {
      await test.step('closed normally, with the slide still up', async () => {
        await showSong(1)
        await server.stop()
        await server.start()
        expect(await offer()).toBeNull()
      })

      await test.step('dismissed, for good', async () => {
        await showSong(1)
        await crash()
        await openApp(page)
        await page.getByTestId('interrupted-slide-dismiss').click()
        await expect(page.getByTestId('interrupted-slide')).toBeHidden()
        expect((await live()).temporaryContent).toBeNull()
        await crash()
        expect(await offer()).toBeNull()
      })

      await test.step('opened again hours later', async () => {
        await showSong(1)
        await server.crash()
        const db = new DatabaseSync(server.databasePath)
        db.exec(
          'UPDATE presentation_state SET updated_at = updated_at - 14400000',
        )
        db.close()
        await server.start()
        expect(await offer()).toBeNull()
      })
    })
  })
