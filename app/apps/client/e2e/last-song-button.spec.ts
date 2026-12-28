import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { answerOf } from './helpers/heavy-work/answer-of'
import type { PresentationState } from '../../server/src/service/presentation/types'

/**
 * T-432: with no song on the screens, one button opens the one shown last,
 * after a crash too. It stands where the song on the screens is named while
 * there is one, and only opens the song's page: nothing goes on the screens.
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
const FIRST = 'E2E First Song'
// As long as a hymn's first line, which is what most songs are named by.
const LAST = 'E2E Last Song, sung by the whole church'
const UNLISTED = 'E2E Unlisted Song'

test.describe
  .serial('The way back to the last song shown', () => {
    test.setTimeout(300_000)

    const server = new ExtraServer()
    let api: APIRequestContext
    const songs: Record<string, number> = {}

    const post = async <T>(path: string, data: object = {}) =>
      answerOf<T>(await api.post(path, { data }))
    const onScreens = async () =>
      (
        await answerOf<PresentationState>(
          await api.get('/api/presentation/state'),
        )
      ).temporaryContent
    const show = (title: string) =>
      post('/api/presentation/temporary-song', {
        songId: songs[title],
        slideIndex: 0,
      })
    const emptyScreens = () => post('/api/presentation/clear-temporary')

    const inControlRoom = (page: Page) =>
      page.getByTestId('control-room-open-last')
    const inSongs = (page: Page) => page.getByTestId('songs-open-last')

    /** A device signed in, and already asked about usage data. */
    const openDevice = async (
      browser: Browser,
      options: BrowserContextOptions = {
        viewport: { width: 1440, height: 900 },
      },
    ) =>
      browser.newContext({ storageState: await api.storageState(), ...options })

    async function openWindow(
      device: BrowserContext,
      path: string,
      language: 'en' | 'ro' = 'en',
    ) {
      const page = await device.newPage()
      await setAppLanguage(page, language)
      await page.goto(`${server.baseURL}${path}`)
      return page
    }

    test.beforeAll(async () => {
      await server.start()
      api = await server.adminRequest()
      // The song list leaves out a hidden category's songs; it can be shown.
      const { id: hiddenId } = await post<{ id: number }>('/api/categories', {
        name: 'E2E Hidden',
        isHidden: true,
      })
      for (const title of [FIRST, LAST, UNLISTED]) {
        const slides = ['One', 'Two'].map((text, sortOrder) => ({
          content: `<p>${title} ${text}</p>`,
          sortOrder,
        }))
        songs[title] = (
          await post<{ id: number }>('/api/songs', {
            title,
            slides,
            categoryId: title === UNLISTED ? hiddenId : null,
          })
        ).id
      }
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('no button before any song was shown; then it follows what is shown, on pages already open', async ({
      browser,
    }) => {
      const context = await openDevice(browser)
      const controlRoom = await openWindow(context, '/present')
      const list = await openWindow(context, '/songs')
      await expect(controlRoom.getByTestId('live-preview')).toBeVisible()
      await expect(list.getByTestId('song-card').first()).toBeVisible()
      await expect(inControlRoom(controlRoom)).toHaveCount(0)
      await expect(inSongs(list)).toHaveCount(0)

      for (const title of [FIRST, LAST]) {
        // On the screens, it is named there as before, and needs no other way.
        await show(title)
        await expect(list.getByTestId('songs-open-on-screen')).toContainText(
          title,
        )
        await expect(inSongs(list)).toHaveCount(0)
        await expect(inControlRoom(controlRoom)).toHaveCount(0)

        await emptyScreens()
        await expect(inControlRoom(controlRoom)).toContainText(title)
        await expect(inSongs(list)).toContainText(title)
      }

      await test.step('hidden, or a verse in its place: Songs still leads back', async () => {
        await post('/api/presentation/temporary-bible', JOHN_3_16)
        await expect(controlRoom.getByRole('main')).toContainText('Ioan 3:16')
        await expect(inControlRoom(controlRoom)).toHaveCount(0)
        await expect(inSongs(list)).toContainText(LAST)
        await show(LAST)
        await post('/api/presentation/clear')
        await expect(inControlRoom(controlRoom)).toContainText(LAST)
        await expect(inSongs(list)).toContainText(LAST)
      })

      await test.step('one the song list leaves out, then with its count reset: still the one shown last', async () => {
        await show(UNLISTED)
        await emptyScreens()
        await expect(inControlRoom(controlRoom)).toContainText(UNLISTED)
        await expect(inSongs(list)).toContainText(UNLISTED)
        await post(`/api/songs/${songs[UNLISTED]}/reset-presentation-count`)
        await list.reload()
        await expect(inSongs(list)).toContainText(UNLISTED)
      })
      await context.close()
    })

    test('after a crash one press opens it from the Control room and from Songs, with nothing on the screens', async ({
      browser,
    }) => {
      await show(FIRST)
      await show(LAST)
      await server.crash()
      await server.start()

      // Wide enough for the button in a song's header too.
      const context = await openDevice(browser, {
        viewport: { width: 1600, height: 900 },
      })
      const page = await openWindow(context, '/present')
      await expect(inControlRoom(page)).toHaveAccessibleName(new RegExp(LAST))
      await inControlRoom(page).click()
      const itsPage = new RegExp(`/songs/${songs[LAST]}(\\?|$)`)
      await expect(page).toHaveURL(itsPage)
      await expect(page.getByRole('heading', { name: LAST })).toBeVisible()
      // Already there: no way to it.
      await expect(page.getByTestId('song-open-last')).toHaveCount(0)

      await page.goto(`${server.baseURL}/songs`)
      await inSongs(page).click()
      await expect(page).toHaveURL(itsPage)

      await page.goto(`${server.baseURL}/songs/${songs[FIRST]}`)
      await page.getByTestId('song-open-last').click()
      await expect(page).toHaveURL(itsPage)
      expect(await onScreens()).toBeNull()
      await context.close()
    })

    /** The button names the song, and its words end inside it. */
    async function namesTheSong(button: Locator, at: string) {
      await expect(button.locator('span')).toHaveText(['Ultima cântare', LAST])
      const { past, room } = await button.evaluate((el) => {
        const words = [...el.querySelectorAll('span')].map((span) =>
          span.getBoundingClientRect(),
        )
        return {
          past:
            Math.max(...words.map((word) => word.right)) -
            el.getBoundingClientRect().right,
          room: words[1].width,
        }
      })
      expect(past, `words past the button ${at}`).toBeLessThan(0)
      expect(room, `room for the song's name ${at}`).toBeGreaterThan(60)
    }

    /** A page's title is there whole. */
    async function notCutOff(heading: Locator) {
      const cutOff = await heading.evaluate(
        (name) => name.scrollWidth - name.clientWidth,
      )
      expect(cutOff, 'the title is cut off').toBeLessThanOrEqual(0)
    }

    test('at every width the button names the song, with its words inside it', async ({
      browser,
    }) => {
      await show(LAST)
      await emptyScreens()
      const context = await openDevice(browser)
      // Romanian, whose words are the longer ones.
      const page = await openWindow(context, '/present', 'ro')
      for (const width of [
        320, 360, 390, 820, 1024, 1072, 1104, 1200, 1280, 1440,
      ]) {
        await page.setViewportSize({ width, height: 800 })
        await namesTheSong(inControlRoom(page), `in the Control room, ${width}`)
      }
      await page.goto(`${server.baseURL}/songs`)
      for (const width of [1440, 1024]) {
        await page.setViewportSize({ width, height: 800 })
        await namesTheSong(inSongs(page), `in Songs, ${width}`)
        await notCutOff(page.getByRole('heading', { name: 'Cântări' }).first())
      }
      // A song's page: its own title needs the room, so the menu names it.
      const inSong = page.getByTestId('song-open-last')
      await page.goto(`${server.baseURL}/songs/${songs[FIRST]}`)
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 800 })
        await expect(inSong).toHaveCount(0)
        await page.getByTestId('song-actions-menu').click()
        await expect(inSong).toContainText(LAST)
        await page.keyboard.press('Escape')
        await expect(inSong).toHaveCount(0)
      }
      await page.setViewportSize({ width: 1600, height: 900 })
      await namesTheSong(inSong, 'on a song, 1600')
      await context.close()
    })

    for (const [device, width, height] of [
      ['phone', 390, 844],
      ['tablet', 820, 1180],
    ] as const) {
      test(`on a ${device}: a tap in the Control room, and in the menu of Songs, whose titles keep their room`, async ({
        browser,
      }) => {
        await show(LAST)
        await emptyScreens()
        const context = await openDevice(browser, {
          viewport: { width, height },
          hasTouch: true,
        })
        const itsPage = new RegExp(`/songs/${songs[LAST]}(\\?|$)`)
        const page = await openWindow(context, '/present')
        await inControlRoom(page).tap()
        await expect(page).toHaveURL(itsPage)

        for (const [path, title, menu, item] of [
          ['/songs', 'Songs', 'songs-actions-menu', 'songs-open-last'],
          [
            `/songs/${songs[FIRST]}`,
            FIRST,
            'song-actions-menu',
            'song-open-last',
          ],
        ] as const) {
          await page.goto(`${server.baseURL}${path}`)
          const heading = page.getByRole('heading', { name: title }).first()
          await expect(heading).toBeVisible()
          await page.getByTestId(menu).tap()
          await expect(page.getByTestId(item)).toContainText(LAST)
          await notCutOff(heading)
          await page.getByTestId(item).tap()
          await expect(page).toHaveURL(itsPage)
        }
        expect(await onScreens()).toBeNull()
        await context.close()
      })
    }
  })
