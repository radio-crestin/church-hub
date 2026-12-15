import { expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'

/**
 * The demo's Music and Live stream pages on a phone: with no church
 * computer behind the demo, its server plays both on stand-ins
 * (browser-server/worker/demo). Music plays the sample hymns on a silent
 * stand-in audio server, so play, pause, next and the volume change the
 * player's state as on the PC; the live stream's scenes switch and a stream
 * starts and stops, with nothing sent anywhere. Nothing plays on the phone.
 * A guest with no church computer and no demo gets a short message instead
 * of controls that do nothing.
 */

const publicApp = new PublicAppServer()

const PHONE = { width: 390, height: 844 }

/** Counts the media the page starts itself: it must start none. */
function countMediaPlays() {
  const counter = window as unknown as { mediaPlays: number }
  counter.mediaPlays = 0
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    counter.mediaPlays += 1
    return play.call(this)
  }
}

async function openPage(page: Page, id: string) {
  await page.getByTestId('mobile-tab-more').click()
  await page.getByTestId(`sidebar-link-${id}`).click()
}

async function seconds(page: Page): Promise<number> {
  const [minutes, rest] = (
    await page.getByTestId('music-current-time').innerText()
  ).split(':')
  return Number(minutes) * 60 + Number(rest)
}

test.describe
  .serial('The demo’s music and live stream on a phone', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('music plays, pauses, moves on and changes volume on the stand-in', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: PHONE,
        hasTouch: true,
        isMobile: true,
      })
      const page = await context.newPage()
      await page.addInitScript(countMediaPlays)
      await page.goto(`${publicApp.url}/demo?lang=en`)
      await waitForApp(page)
      await openPage(page, 'music')

      // It says the demo plays nothing out loud, and shows the hymns.
      await expect(page.getByTestId('remote-control-notice')).toContainText(
        'In the demo',
      )
      await expect(page.getByTestId('church-pc-page-state')).toHaveCount(0)
      const rows = page.getByTestId('music-track-row')
      await expect(rows).toHaveCount(3)

      // Its playlist is in the library.
      await page.getByTestId('workspace-tab-library').tap()
      await page.getByText('Before the service').tap()
      await expect(rows).toHaveCount(3)

      // A tapped hymn plays: its time runs.
      await rows.filter({ hasText: 'Amazing Grace' }).tap()
      const playPause = page.getByTestId('music-play-pause')
      await expect(playPause).toHaveAttribute('title', 'Pause')
      await expect(page.getByTestId('music-now-playing')).toContainText(
        'Amazing Grace',
      )
      await expect
        .poll(() => seconds(page), { timeout: 10_000 })
        .toBeGreaterThan(1)

      // Paused, its time stops.
      await playPause.tap()
      await expect(playPause).toHaveAttribute('title', 'Play')
      const pausedAt = await seconds(page)
      await page.waitForTimeout(1500)
      expect(await seconds(page)).toBe(pausedAt)

      // Queued, the next hymn plays on Next.
      await playPause.tap()
      await rows
        .filter({ hasText: 'Ein feste Burg' })
        .getByTestId('music-track-queue')
        .tap()
      await page.getByTestId('music-next').tap()
      await expect(page.getByTestId('music-now-playing')).toContainText(
        'Ein feste Burg',
      )

      // The volume set is the player's: a page opened again reads it back.
      const volume = page.getByRole('slider', { name: 'Volume' })
      await volume.fill('0.3')
      await page.waitForTimeout(1500)
      await expect(volume).toHaveValue('0.3')
      await page.getByTestId('mobile-tab-songs').tap()
      // Elsewhere, the music playing sits in the phone's bottom bar.
      await expect(page.getByTestId('music-bar')).toBeVisible()
      await openPage(page, 'music')
      await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue(
        '0.3',
      )
      await expect(page.getByTestId('music-now-playing')).toContainText(
        'Ein feste Burg',
      )

      // Nothing played on the phone itself.
      expect(
        await page.evaluate(
          () => (window as unknown as { mediaPlays: number }).mediaPlays,
        ),
      ).toBe(0)
      await context.close()
    })

    test('the live stream switches scenes and starts and stops a stream', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: PHONE,
        hasTouch: true,
        isMobile: true,
      })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/demo?lang=en`)
      await waitForApp(page)
      await openPage(page, 'livestream')

      await expect(page.getByTestId('remote-control-notice')).toContainText(
        'simulated',
      )
      const sermon = page.getByRole('button', { name: 'Predică' })
      await sermon.tap()
      await expect(sermon).toContainText('Active')

      await page.getByRole('button', { name: 'Start livestream' }).tap()
      const stop = page.getByRole('button', { name: 'Stop livestream' })
      await expect(stop).toBeVisible()
      await stop.tap()
      await expect(
        page.getByRole('button', { name: 'Start livestream' }),
      ).toBeVisible()
      await context.close()
    })

    test('a guest with no church computer reads why, with no music controls', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: PHONE,
        hasTouch: true,
        isMobile: true,
      })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/music`)
      await waitForApp(page)
      await expect(page.locator('html')).toHaveAttribute(
        'data-app-runtime',
        'guest',
      )
      await expect(page.getByTestId('church-pc-page-state')).toBeVisible()
      await expect(page.getByTestId('music-play-pause')).toHaveCount(0)
      await page.getByTestId('mobile-tab-more').click()
      await expect(page.getByTestId('sidebar-link-music')).toBeVisible()
      await expect(page.getByTestId('sidebar-music')).toHaveCount(0)
      await context.close()
    })
  })
