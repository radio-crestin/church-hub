import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * The sidebar keeps a row for the music loaded on the church computer,
 * playing or paused, on every page: the track (a link to Music), play or
 * pause, stop and the volume (the player's own, in a popover). Collapsed to
 * icons it keeps play or pause, named after the track, and the volume; on a
 * phone it sits in the menu drawer. It doesn't follow the phone's bottom
 * bar, hidden on pause: the row stays. Stopped, both are gone.
 */

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
test.afterEach(({ page }) => stopMusic(page))

const AMAZING = 'Amazing Grace'

const trackRow = (page: Page) =>
  page.getByTestId('music-track-row').filter({ hasText: AMAZING })

async function playAmazingGrace(page: Page) {
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
  await trackRow(page).click()
  await expect(trackRow(page)).toHaveAttribute('data-current', 'true')
}

test.describe('The music row in the sidebar on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('plays, pauses and stops from any page, collapsed too', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const row = page.getByTestId('sidebar-music')
    const toggle = row.getByTestId('sidebar-music-play-pause')
    await expect(row).toHaveAttribute('data-state', 'playing')
    await expect(row.getByTestId('sidebar-music-track-title')).toHaveText(
      AMAZING,
    )
    await expect(toggle).toHaveAccessibleName(`Pause ${AMAZING}`)

    // Paused from the sidebar, the Music page follows; the row stays.
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName(`Play ${AMAZING}`)
    await expect(
      trackRow(page).getByTestId('music-current-toggle'),
    ).toHaveAttribute('data-state', 'paused')
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'playing')

    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)

    // The volume set from the sidebar is the player's: reopened, it holds.
    await row.getByTestId('sidebar-music-volume').click()
    const volume = page
      .getByTestId('sidebar-music-volume-panel')
      .getByRole('slider', { name: 'Volume' })
    await expect(volume).toBeVisible()
    const startVolume = await volume.inputValue()
    const nextVolume = startVolume === '0.3' ? '0.6' : '0.3'
    await volume.fill(nextVolume)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)
    await page.getByTestId('sidebar-link-bible').click()
    await row.getByTestId('sidebar-music-volume').click()
    await expect(volume).toHaveValue(nextVolume)
    await volume.fill(startVolume)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)

    // Collapsed to icons: play or pause, named after the track, and the
    // volume.
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-collapsed',
      'true',
    )
    await expect(row.getByTestId('sidebar-music-track')).toBeHidden()
    await expect(row.getByTestId('sidebar-music-stop')).toBeHidden()
    await expect(toggle).toBeVisible()
    await expect(row.getByTestId('sidebar-music-volume')).toBeVisible()
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName(`Play ${AMAZING}`)
    await page.getByTestId('sidebar-collapse-toggle').click()

    // Its title opens Music.
    await row.getByTestId('sidebar-music-track').click()
    await expect(page).toHaveURL(/\/music$/)

    // Stopped: the row goes; no page header ever had one.
    await row.getByTestId('sidebar-music-stop').click()
    await expect(row).toHaveCount(0)
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page.getByTestId('page-header')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Now playing' })).toHaveCount(
      0,
    )
  })
})

test.describe('The music row in the sidebar on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('sits in the menu drawer and stays on pause', async ({ page }) => {
    await playAmazingGrace(page)
    await page.getByTestId('mobile-tab-songs').tap()
    const bar = page.getByTestId('music-bar')
    await expect(bar).toBeVisible()

    await page.getByTestId('phone-menu-button').tap()
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-open',
      'true',
    )
    const row = page.getByTestId('sidebar-music')
    await expect(row).toBeInViewport()
    await expect(row.getByTestId('sidebar-music-track-title')).toHaveText(
      AMAZING,
    )
    await expect(row.getByTestId('sidebar-music-stop')).toBeVisible()
    const toggle = row.getByTestId('sidebar-music-play-pause')
    const toggleBox = await toggle.boundingBox()
    expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(36)

    // Paused: the bottom bar goes (a phone's rule), the row stays.
    await toggle.tap()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(bar).toHaveCount(0)

    // The volume opens by touch, over the drawer.
    await row.getByTestId('sidebar-music-volume').tap()
    await expect(
      page
        .getByTestId('sidebar-music-volume-panel')
        .getByRole('slider', { name: 'Volume' }),
    ).toBeInViewport()
    await row.getByTestId('sidebar-music-volume').tap()
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)

    // Its title opens Music, and the drawer closes.
    await row.getByTestId('sidebar-music-track').tap()
    await expect(page).toHaveURL(/\/music$/)
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-open',
      'false',
    )
  })
})

test.describe('The volume popover opens on hover', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const BURG = 'Ein feste Burg ist unser Gott'

  test('hover opens it, it stays over the panel and closes once the pointer leaves both', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const button = page.getByTestId('sidebar-music-volume')
    const panel = page.getByTestId('sidebar-music-volume-panel')
    await button.hover()
    await expect(panel).toBeVisible()

    // Crossing to the panel and resting there keeps it open.
    await panel.getByRole('slider', { name: 'Volume' }).hover()
    await page.waitForTimeout(500)
    await expect(panel).toBeVisible()

    // Away from both, it closes after its short grace.
    await page.mouse.move(900, 450)
    await expect(panel).toHaveCount(0)
  })

  test('a drag on the slider never closes it, even past its edge', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const button = page.getByTestId('sidebar-music-volume')
    const panel = page.getByTestId('sidebar-music-volume-panel')
    const slider = panel.getByRole('slider', { name: 'Volume' })
    await button.hover()
    const startVolume = await slider.inputValue()
    const box = await slider.boundingBox()
    if (!box) throw new Error('no slider')

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width + 300, box.y - 200, { steps: 10 })
    await page.waitForTimeout(500)
    await expect(panel).toBeVisible()
    // Let go outside both: then it closes.
    await page.mouse.up()
    await expect(panel).toHaveCount(0)

    await button.hover()
    await slider.fill(startVolume)
    await page.mouse.move(900, 450)
    await expect(panel).toHaveCount(0)
  })

  test('keyboard focus opens it, Tab goes in and Escape closes it for good', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const button = page.getByTestId('sidebar-music-volume')
    const panel = page.getByTestId('sidebar-music-volume-panel')
    await page.getByTestId('sidebar-music-stop').focus()
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await expect(panel).toBeVisible()

    await page.keyboard.press('Tab')
    await expect(panel.locator(':focus')).toHaveCount(1)

    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(button).toBeFocused()
    // Focus back on the speaker doesn't open it again.
    await page.waitForTimeout(400)
    await expect(panel).toHaveCount(0)
  })

  test('the player is its own section, the same height playing or paused, short title or long', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const section = page.getByTestId('sidebar-music-section')
    const sidebar = page.getByTestId('main-sidebar')
    await expect(section.getByRole('heading', { name: 'Music' })).toBeVisible()
    // Its own section: outside the pages' list, above the account's.
    await expect(
      sidebar.locator('nav [data-testid="sidebar-music-section"]'),
    ).toHaveCount(0)
    const accountBox = await page
      .getByTestId('sidebar-account-section')
      .boundingBox()
    const playingBox = await section.boundingBox()
    expect(playingBox?.y ?? 0).toBeLessThan(accountBox?.y ?? 0)

    await page.getByTestId('sidebar-music-play-pause').click()
    await expect(page.getByTestId('sidebar-music')).toHaveAttribute(
      'data-state',
      'paused',
    )
    expect((await section.boundingBox())?.height).toBe(playingBox?.height)

    // A long title is cut short, its whole name in a tooltip; nothing moves.
    await page.getByTestId('music-track-row').filter({ hasText: BURG }).click()
    const track = page.getByTestId('sidebar-music-track')
    await expect(track).toHaveAttribute('title', BURG)
    await expect(page.getByTestId('sidebar-music-track-title')).toHaveText(BURG)
    expect((await section.boundingBox())?.height).toBe(playingBox?.height)
  })

  test('narrow, the title goes on its own line above the controls', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const track = page.getByTestId('sidebar-music-track')
    const controls = page.getByTestId('sidebar-music-controls')
    const setWidth = async (width: number) => {
      await page.evaluate(
        (w) => localStorage.setItem('sidebar-width', String(w)),
        width,
      )
      await page.reload()
      await expect(track).toBeVisible()
    }

    await setWidth(400)
    let [trackBox, controlsBox] = await Promise.all([
      track.boundingBox(),
      controls.boundingBox(),
    ])
    expect(Math.abs((trackBox?.y ?? 0) - (controlsBox?.y ?? 0))).toBeLessThan(2)
    const toggle = page.getByTestId('sidebar-music-play-pause')
    const toggleSize = (await toggle.boundingBox())?.width

    await setWidth(224)
    ;[trackBox, controlsBox] = await Promise.all([
      track.boundingBox(),
      controls.boundingBox(),
    ])
    expect(controlsBox?.y ?? 0).toBeGreaterThanOrEqual(
      (trackBox?.y ?? 0) + (trackBox?.height ?? 0) - 1,
    )
    // The controls keep their size.
    expect((await toggle.boundingBox())?.width).toBe(toggleSize)

    await page.evaluate(() => localStorage.removeItem('sidebar-width'))
  })
})
