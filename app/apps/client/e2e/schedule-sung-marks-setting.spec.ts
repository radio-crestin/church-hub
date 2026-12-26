import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { rememberAppSettings } from './helpers/keep-app-settings'
import { signedInUser } from './helpers/signed-in-user'
import { SHOW_SUNG_MARKS_SETTING } from '../../server/src/service/schedules/sungMarksSetting'

/**
 * The "sung / read" circle beside each item of a presentation (CH-402): hidden
 * unless Settings › Presentations shows it, on the presentation page and in the
 * side panel, on the PC and on a phone; what was marked stays marked.
 */

const PC = { width: 1400, height: 900 }
const PHONE = { width: 390, height: 844 }
const PAGE_CIRCLES = 'schedule-item-sung-toggle'

async function sungFlags(request: APIRequestContext, scheduleId: number) {
  const { data } = await (
    await request.get(`/api/schedules/${scheduleId}`)
  ).json()
  return data.items.map((item: { isSung: boolean }) => item.isSung)
}

/** How far the first item's title starts from the left edge of its row. */
async function titleOffset(page: Page, title: string) {
  const row = page.getByTestId('schedule-item').first()
  const rowBox = await row.boundingBox()
  const titleBox = await row.getByText(title).boundingBox()
  return (titleBox?.x ?? 0) - (rowBox?.x ?? 0)
}

test('the circles are hidden until Settings › Presentations shows them, and the marks are kept', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const restore = await rememberAppSettings(request, [SHOW_SUNG_MARKS_SETTING])
  await request.delete(`/api/settings/app_settings/${SHOW_SUNG_MARKS_SETTING}`)

  const title = `Cântare cu cerc ${Date.now()}`
  const song = (
    await (
      await request.post('/api/songs', {
        data: { title, slides: [{ content: title, sortOrder: 0 }] },
      })
    ).json()
  ).data
  const schedule = (
    await (
      await request.post('/api/schedules', { data: { title: `P ${title}` } })
    ).json()
  ).data
  await request.post(`/api/schedules/${schedule.id}/items`, {
    data: { songId: song.id },
  })
  await request.post(`/api/schedules/${schedule.id}/items`, {
    data: { slideType: 'announcement', slideContent: 'Anunț cu cerc' },
  })

  // Someone who may open presentations but not Settings, on their phone.
  const token = await signedInUser(request, baseURL as string, [
    'programs.view',
    'programs.edit',
    'songs.view',
  ])
  const phoneContext = await browser.newContext({
    baseURL,
    viewport: PHONE,
    storageState: { cookies: [], origins: [] },
  })

  try {
    await phoneContext.addCookies([
      { name: 'user_auth', value: token, url: baseURL as string },
    ])
    const phone = await phoneContext.newPage()
    await page.addInitScript((id: number) => {
      window.localStorage.setItem('church-hub-language', 'ro')
      window.localStorage.setItem('song-detail:schedules-open', 'true')
      window.localStorage.setItem('songPage.selectedScheduleId', String(id))
    }, schedule.id)
    await page.setViewportSize(PC)

    let offsetWithout = 0

    await test.step('hidden by default on the page, the phone and the side panel', async () => {
      await page.goto(`/schedules/${schedule.id}`)
      await expect(page.getByTestId('schedule-item')).toHaveCount(2)
      await page.waitForLoadState('networkidle')
      await expect(page.getByTestId(PAGE_CIRCLES)).toHaveCount(0)
      offsetWithout = await titleOffset(page, title)

      await phone.goto(`/schedules/${schedule.id}`)
      await expect(phone.getByTestId('schedule-item')).toHaveCount(2)
      await phone.waitForLoadState('networkidle')
      await expect(phone.getByTestId(PAGE_CIRCLES)).toHaveCount(0)

      await page.goto(`/songs/${song.id}`)
      const panel = page.getByTestId('schedule-songs-panel')
      await expect(panel.getByTestId('schedule-song-item')).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect(panel.getByTestId('schedule-song-sung-toggle')).toHaveCount(
        0,
      )
      await expect(panel.getByTestId('schedule-slide-sung-toggle')).toHaveCount(
        0,
      )
    })

    await test.step('the setting shows them, on an open phone too', async () => {
      await page.goto('/settings/presentations')
      const toggle = page.getByTestId('presentations-show-sung-marks')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await expect(phone.getByTestId(PAGE_CIRCLES)).toHaveCount(2)

      await page.goto(`/songs/${song.id}`)
      const panel = page.getByTestId('schedule-songs-panel')
      await panel.getByTestId('schedule-song-sung-toggle').click()
      await expect
        .poll(() => sungFlags(request, schedule.id))
        .toEqual([true, false])

      await page.goto(`/schedules/${schedule.id}`)
      await expect(page.getByTestId(PAGE_CIRCLES)).toHaveCount(2)
      // Hidden, they gave their room to the title.
      expect(await titleOffset(page, title)).toBeGreaterThan(offsetWithout + 20)
    })

    await test.step('hidden and shown again, the mark is still there', async () => {
      const toggle = page.getByTestId('presentations-show-sung-marks')
      await page.goto('/settings/presentations')
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await toggle.click()
      await expect(phone.getByTestId(PAGE_CIRCLES)).toHaveCount(0)
      expect(await sungFlags(request, schedule.id)).toEqual([true, false])

      await toggle.click()
      await expect(phone.getByTestId(PAGE_CIRCLES)).toHaveCount(2)
      await page.goto(`/schedules/${schedule.id}`)
      await expect(page.getByTestId(PAGE_CIRCLES).first()).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.getByTestId(PAGE_CIRCLES).last()).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    })
  } finally {
    await phoneContext.close()
    await restore()
    await request.delete(`/api/schedules/${schedule.id}`).catch(() => {})
    await request.delete(`/api/songs/${song.id}`).catch(() => {})
  }
})
