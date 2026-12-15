import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { selectOption } from './helpers/select-option'

/**
 * The Mixing page (features/mixing) against the demo mixer: the menu
 * item follows mixing.view (on a phone too), Setup connects and disconnects,
 * and the strips' faders and mutes reach the console. The Mixer's scenes
 * are in mixing-scenes.spec.ts. The default `page` and `request` are
 * the super admin's.
 */

interface Strip {
  id: string
  on: boolean
  level: number
}

const DRUMS = 'ch/13'

async function drums(request: APIRequestContext): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  return channels.find((strip) => strip.id === DRUMS) as Strip
}

async function useDemoMixer(request: APIRequestContext) {
  const res = await request.post('/api/mixing/connect', {
    data: { kind: 'practice' },
  })
  expect((await res.json()).data.state).toBe('connected')
}

/** A browser signed in as a new user with only these permissions. */
async function pageAs(
  browser: Browser,
  page: Page,
  request: APIRequestContext,
  permissions: string[],
): Promise<Page> {
  const created = await request.post('/api/users', {
    data: { name: `E2E Mixing ${Date.now()}`, permissions },
  })
  expect(created.ok()).toBe(true)
  const token = (await created.json()).data.token as string
  const state = await page.context().storageState()
  const context = await browser.newContext({
    storageState: {
      ...state,
      cookies: state.cookies.map((cookie) =>
        cookie.name === 'user_auth' ? { ...cookie, value: token } : cookie,
      ),
    },
  })
  const userPage = await context.newPage()
  await setAppLanguage(userPage, 'en')
  return userPage
}

test.describe('Mixing page', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the menu has Mixing in Live only for who may see the mixer', async ({
    browser,
    page,
    request,
  }) => {
    await page.goto('/songs')
    const live = page
      .getByTestId('main-sidebar')
      .getByRole('region', { name: 'Live' })
    await expect(live.getByTestId('sidebar-link-mixing')).toBeVisible({
      timeout: 15_000,
    })
    await live.getByTestId('sidebar-link-mixing').click()
    await expect(page).toHaveURL(/\/mixing/)
    await expect(page.getByTestId('mixing-page')).toBeVisible()

    const singer = await pageAs(browser, page, request, ['songs.view'])
    await singer.goto('/songs')
    await expect(singer.getByTestId('sidebar-link-songs')).toBeVisible({
      timeout: 15_000,
    })
    await expect(singer.getByTestId('sidebar-link-mixing')).toHaveCount(0)
    await singer.goto('/mixing')
    await expect(singer).not.toHaveURL(/\/mixing/)
    await expect(singer.getByTestId('mixing-page')).toHaveCount(0)
    await singer.context().close()
  })

  test.describe('on a phone', () => {
    test.use({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })

    test('the menu opens Mixing in its phone layout', async ({
      page,
      request,
    }) => {
      await useDemoMixer(request)
      await page.goto('/songs')
      await page.getByTestId('mobile-tab-more').click()
      await page.getByTestId('sidebar-link-mixing').click()
      await expect(page.getByTestId('mixing-page')).toBeVisible()
      await page.getByTestId('mixing-tab-mixer').click()

      // The scene selector on top, wide and easy to tap.
      const selector = page.getByTestId('mixing-scene-selector')
      const selectorBox = await selector.boundingBox()
      expect(selectorBox?.height).toBeGreaterThanOrEqual(44)
      expect(selectorBox?.width).toBeGreaterThan(250)
      // Main and Console join Channels and Buses; the strips swipe sideways.
      await expect(page.getByTestId('mixing-view-main')).toBeVisible()
      await expect(page.getByTestId('mixing-view-console')).toBeVisible()
      await page.getByTestId('mixing-view-main').click()
      await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
      await page.getByTestId('mixing-view-channels').click()
      const mute = await page
        .getByTestId(`mixing-strip-${DRUMS}-mute`)
        .boundingBox()
      expect(mute?.height).toBeGreaterThanOrEqual(44)

      // A strip's settings open as a full-height sheet.
      await page.getByTestId(`mixing-strip-${DRUMS}-open`).click()
      const sheet = page.getByTestId('mixing-inspector')
      await expect(sheet).toContainText('Tobe')
      const sheetBox = await sheet.boundingBox()
      expect(sheetBox?.width).toBe(390)
      expect(sheetBox?.height).toBeGreaterThanOrEqual(840)
      await page.getByTestId('mixing-inspector-close').click()
      await expect(sheet).toHaveCount(0)
    })
  })

  test('Setup connects the demo mixer, and the Service tab shows its strips', async ({
    page,
    request,
  }) => {
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing')
    await expect(page.getByText('No mixer connected')).toBeVisible()

    await page.getByTestId('mixing-open-setup').click()
    await expect(page).toHaveURL(/tab=setup/)
    await expect(page.getByTestId('mixing-tab-setup')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.getByTestId('mixing-try-demo').click()
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'Demo mixer (X32) · Connected',
    )
    await expect(page.getByTestId('mixing-demo-option')).toHaveCount(0)

    await page.getByTestId('mixing-tab-service').click()
    await expect(page).not.toHaveURL(/tab=/)
    // The named channels and the main mix; not the unnamed ones.
    await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Pastor')
    await expect(page.getByTestId(`mixing-strip-${DRUMS}`)).toContainText(
      'Tobe',
    )
    await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
    await expect(page.getByTestId('mixing-strip-ch/17')).toHaveCount(0)

    await page.getByTestId('mixing-tab-mixer').click()
    await expect(page.getByTestId('mixing-strip-ch/32')).toBeAttached()
    await page.getByTestId('mixing-layer').getByText('Buses').click()
    await expect(page.getByTestId('mixing-strip-bus/01')).toContainText(
      'Monitor 1',
    )
    await expect(page.getByTestId('mixing-strip-ch/01')).toHaveCount(0)
    await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
  })

  test('a fader and a mute reach the mixer, from the keyboard and the mouse', async ({
    page,
    request,
  }) => {
    await useDemoMixer(request)
    const before = await drums(request)
    try {
      await page.goto('/mixing')
      const fader = page.getByTestId(`mixing-strip-${DRUMS}-fader`)
      const level = page.getByTestId(`mixing-strip-${DRUMS}-level`)
      await expect(fader).toHaveAttribute('role', 'slider')

      await fader.focus()
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
      await expect
        .poll(async () => (await drums(request)).level)
        .toBeCloseTo(before.level - 3, 0)
      await expect(level).toHaveText(`${(before.level - 3).toFixed(1)} dB`)

      // A tap alone leaves it where it is; dragging up raises it.
      const box = await fader.boundingBox()
      if (!box) throw new Error('the fader has no size')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.mouse.click(x, y)
      await expect(level).toHaveText(`${(before.level - 3).toFixed(1)} dB`)
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y - 20, { steps: 5 })
      await page.mouse.up()
      await expect
        .poll(async () => (await drums(request)).level)
        .toBeGreaterThan(before.level - 3)

      const mute = page.getByTestId(`mixing-strip-${DRUMS}-mute`)
      await expect(mute).toHaveAttribute('aria-pressed', String(!before.on))
      await mute.click()
      await expect(mute).toHaveAttribute('aria-pressed', String(before.on))
      await expect.poll(async () => (await drums(request)).on).toBe(!before.on)
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'channel', number: 13 },
              param: 'on',
              value: before.on,
            },
            {
              target: { kind: 'channel', number: 13 },
              param: 'level',
              value: before.level,
            },
          ],
        },
      })
    }
  })

  test('the strips follow a change made elsewhere', async ({
    page,
    request,
  }) => {
    await useDemoMixer(request)
    const before = await drums(request)
    const level = before.level === -20 ? -15 : -20
    try {
      await page.goto('/mixing')
      await expect(page.getByTestId(`mixing-strip-${DRUMS}-level`)).toHaveText(
        `${before.level.toFixed(1)} dB`,
      )
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'channel', number: 13 },
              param: 'level',
              value: level,
            },
          ],
        },
      })
      await expect(page.getByTestId(`mixing-strip-${DRUMS}-level`)).toHaveText(
        `${level.toFixed(1)} dB`,
      )
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'channel', number: 13 },
              param: 'level',
              value: before.level,
            },
          ],
        },
      })
    }
  })

  test('the Changes drawer lists a change, undoes it, and resumes what is held', async ({
    page,
    request,
  }) => {
    await useDemoMixer(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    const before = await drums(request)
    try {
      await page.goto('/mixing')
      await page.getByTestId('mixing-changes-toggle').click()
      const drawer = page.getByTestId('mixing-changes')
      await expect(drawer).toBeVisible()

      const newestChange = async () => {
        const res = await request.get('/api/mixing/changes?limit=1')
        return (await res.json()).data.changes[0] ?? { id: 0 }
      }
      const lastId = (await newestChange()).id as number
      await page.getByTestId(`mixing-strip-${DRUMS}-mute`).click()
      // The change the mute made, by its id: the undo is logged above it.
      let changeId = 0
      await expect
        .poll(async () => {
          const newest = await newestChange()
          changeId = newest.id
          return newest.id > lastId ? newest.change : null
        })
        .toEqual({
          target: { kind: 'channel', number: 13 },
          param: 'on',
          value: !before.on,
        })
      const row = drawer.getByTestId(`mixing-change-${changeId}`)
      await expect(row).toContainText(before.on ? 'On → Muted' : 'Muted → On')
      await expect(row.locator('..').locator('..')).toContainText('Super Admin')

      // The operator's own move is held by hand: automation leaves it alone.
      const lock = drawer.getByTestId('mixing-lock-channel:13:on')
      await expect(lock).toContainText('Tobe · Mute')
      await expect(page.getByTestId('mixing-changes-toggle')).toContainText(
        '1 held',
      )
      await expect(
        page.getByTestId(`mixing-strip-${DRUMS}-resume`),
      ).toBeVisible()

      // Automation leaves a held control alone, and the drawer says so.
      const skipped = await request.post('/api/mixing/test/apply-tracked', {
        data: {
          source: 'automation',
          reason: 'E2E scene',
          changes: [
            {
              target: { kind: 'channel', number: 13 },
              param: 'on',
              value: before.on,
            },
          ],
        },
      })
      expect(skipped.ok()).toBe(true)
      await expect(
        drawer.getByTestId('mixing-change-group').first(),
      ).toContainText('Automation · E2E scene')
      await expect(
        drawer.getByTestId('mixing-change-group').first(),
      ).toContainText('Not made: held by hand')

      await row.getByRole('button', { name: /^Undo the change/ }).click()
      await expect.poll(async () => (await drums(request)).on).toBe(before.on)
      await expect(row).toContainText('Undone')
      await expect(
        drawer
          .getByTestId(/^mixing-change-\d+$/)
          .filter({ hasText: 'Tobe · Mute' })
          .first(),
      ).toContainText(before.on ? 'Muted → On' : 'On → Muted')
      await expect(
        drawer.getByTestId('mixing-change-group').first(),
      ).toContainText('Undo')

      await lock.getByRole('button', { name: 'Resume' }).click()
      await expect(lock).toHaveCount(0)
      await expect(
        page.getByTestId(`mixing-strip-${DRUMS}-resume`),
      ).toHaveCount(0)
      await expect(page.getByTestId('mixing-changes-toggle')).not.toContainText(
        'held',
      )

      // The drawer stays open on this computer until closed.
      await page.reload()
      await expect(drawer).toBeVisible()
      await drawer.getByRole('button', { name: 'Close changes' }).click()
      await expect(drawer).toHaveCount(0)
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'channel', number: 13 },
              param: 'on',
              value: before.on,
            },
          ],
        },
      })
      await request.post('/api/mixing/locks/resume', { data: { all: true } })
    }
  })

  test('Setup says when a mixer does not answer, and who may set it up', async ({
    browser,
    page,
    request,
  }) => {
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing?tab=setup')
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'No mixer chosen yet',
    )

    // Nothing answers OSC on the discard port.
    await page.getByLabel('IP address').fill('127.0.0.1')
    await page.getByLabel('Port').fill('9')
    await page
      .getByTestId('mixing-connect-address')
      .getByRole('button', { name: 'Connect' })
      .click()
    const current = page.getByTestId('mixing-current-console')
    await expect(current).toContainText('Mixer not answering', {
      timeout: 20_000,
    })
    await expect(current).toContainText('Nothing answered at this address')
    await page.getByTestId('mixing-tab-service').click()
    await expect(page.getByText('The mixer isn’t answering')).toBeVisible()

    await page.getByTestId('mixing-tab-setup').click()
    await page.getByTestId('mixing-disconnect').click()
    await expect(current).toContainText('No mixer chosen yet')

    // The preacher's channel: chosen in Setup, the Service tab stops asking.
    await useDemoMixer(request)
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })
    await page.goto('/mixing')
    await expect(page.getByTestId('mixing-no-preacher')).toBeVisible()
    await page
      .getByTestId('mixing-no-preacher')
      .getByRole('button', { name: 'Choose' })
      .click()
    await selectOption(
      page.getByTestId('mixing-preacher-channel').getByRole('combobox'),
      { label: 'Tobe (Ch 13)' },
    )
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/safety')).json()).data
            .preacherChannel,
      )
      .toBe(13)
    await page.getByTestId('mixing-tab-service').click()
    await expect(page.getByTestId(`mixing-strip-${DRUMS}`)).toBeVisible()
    await expect(page.getByTestId('mixing-no-preacher')).toHaveCount(0)
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })

    // Someone who may watch but not set up or change the mixer.
    await useDemoMixer(request)
    const watcher = await pageAs(browser, page, request, ['mixing.view'])
    await watcher.goto('/mixing')
    await expect(watcher.getByTestId('mixing-view-only-notice')).toBeVisible()
    await expect(
      watcher.getByTestId(`mixing-strip-${DRUMS}-mute`),
    ).toBeDisabled()
    await expect(
      watcher.getByTestId(`mixing-strip-${DRUMS}-fader`),
    ).toHaveAttribute('aria-disabled', 'true')
    await watcher.goto('/mixing?tab=setup')
    await expect(watcher.getByTestId('mixing-setup-locked')).toBeVisible()
    await expect(watcher.getByTestId('mixing-disconnect')).toHaveCount(0)
    await expect(watcher.getByTestId('mixing-search-network')).toBeDisabled()
    await watcher.context().close()
  })
})
