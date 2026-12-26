import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * The sidebar keeps a row for the music loaded on the church computer,
 * playing or paused, on every page: the track (a link to Music),
 * previous, play or pause, next, stop and the volume (the player's own, in a
 * popover). Collapsed to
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
const BURG = 'Ein feste Burg ist unser Gott'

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
    // The section shows the track, with no "Music" heading above it.
    await expect(
      page.getByTestId('sidebar-music-section').getByRole('heading'),
    ).toHaveCount(0)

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
    await expect(row.getByTestId('sidebar-music-previous')).toBeHidden()
    await expect(row.getByTestId('sidebar-music-next')).toBeHidden()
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

/** Amazing Grace plays; Burg waits after it in the queue. */
async function playWithOneWaiting(page: Page) {
  // Another spec's queue may still be on this server.
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
  const clear = page.getByTestId('music-clear-queue')
  if (await clear.isVisible()) await clear.click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(0)

  await trackRow(page).click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(1)
  await page
    .getByTestId('music-track-row')
    .filter({ hasText: BURG })
    .getByTestId('music-track-queue')
    .click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(2)
}

/** Every control is inside the section, side by side, the title in view. */
async function expectRowFits(page: Page) {
  const section = page.getByTestId('sidebar-music-section')
  const box = (await section.boundingBox())!
  const title = (await section
    .getByTestId('sidebar-music-track-title')
    .boundingBox())!
  expect(title.width).toBeGreaterThan(80)
  let right = box.x
  for (const button of ['previous', 'play-pause', 'next', 'stop', 'volume']) {
    const b = (await section
      .getByTestId(`sidebar-music-${button}`)
      .boundingBox())!
    expect(b.x, button).toBeGreaterThanOrEqual(right)
    right = b.x + b.width
    // Beside the title or under it, never over it.
    expect(
      b.x >= title.x + title.width || b.y >= title.y + title.height,
      button,
    ).toBe(true)
  }
  expect(right).toBeLessThanOrEqual(box.x + box.width)
}

test('previous and next change the track, as on the Music page, and are greyed out at the queue’s ends', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await playWithOneWaiting(page)
  const row = page.getByTestId('sidebar-music')
  const title = row.getByTestId('sidebar-music-track-title')
  const previous = row.getByTestId('sidebar-music-previous')
  const next = row.getByTestId('sidebar-music-next')

  await expect(previous).toHaveAccessibleName('Previous track')
  await expect(next).toHaveAccessibleName('Next track')
  await expect(previous).toBeDisabled()
  await expect(page.getByTestId('music-previous')).toBeDisabled()
  await expect(next).toBeEnabled()

  await next.click()
  await expect(title).toHaveText(BURG)
  await expect(next).toBeDisabled()
  await expect(page.getByTestId('music-next')).toBeDisabled()

  // From another page too.
  await page.getByTestId('sidebar-link-songs').click()
  await expect(page).toHaveURL(/\/songs/)
  await previous.click()
  await expect(title).toHaveText(AMAZING)
  await expect(previous).toBeDisabled()
})

for (const width of [224, 288, 400]) {
  test(`every control and the title fit in a ${width}px sidebar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(
      (w) => localStorage.setItem('sidebar-width', String(w)),
      width,
    )
    await playAmazingGrace(page)
    await expect(page.getByTestId('sidebar-music')).toBeVisible()
    expect((await page.getByTestId('main-sidebar').boundingBox())!.width).toBe(
      width,
    )
    await expectRowFits(page)
  })
}

for (const width of [320, 390]) {
  test(`every control and the title fit in the menu of a ${width}px phone`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await playAmazingGrace(page)
    await page.getByTestId('phone-menu-button').click()
    // The drawer slides in.
    await expect
      .poll(
        async () => (await page.getByTestId('main-sidebar').boundingBox())?.x,
      )
      .toBe(0)
    await expectRowFits(page)
  })
}
