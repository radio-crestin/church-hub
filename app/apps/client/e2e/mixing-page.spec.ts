import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The Mixing page (features/mixing) against the demo mixer: the menu
 * item follows mixing.use and Setup mixing.setup; the strips follow changes
 * made elsewhere, and the Changes drawer undoes and resumes. Connecting the
 * demo and its faders and mutes are in mixing-demo-mixer.spec.ts. The Mixer's scenes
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

  test('only who may see the mixer has Mixing, and only who may set it up has Setup', async ({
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

    // Someone who may open Mixing (so change the sound) but not set it up.
    await useDemoMixer(request)
    const watcher = await pageAs(browser, page, request, ['mixing.use'])
    await watcher.goto('/mixing')
    await expect(
      watcher.getByTestId(`mixing-strip-${DRUMS}-mute`),
    ).toBeEnabled()
    await expect(
      watcher.getByTestId(`mixing-strip-${DRUMS}-fader`),
    ).not.toHaveAttribute('aria-disabled', 'true')
    await watcher.goto('/mixing?tab=setup')
    await expect(watcher.getByTestId('mixing-setup-locked')).toBeVisible()
    await expect(watcher.getByTestId('mixing-disconnect')).toHaveCount(0)
    await expect(watcher.getByTestId('mixing-search-network')).toBeDisabled()
    await watcher.context().close()
  })

  test('the strips follow a change made elsewhere; the Changes drawer lists a change, undoes it, and resumes what is held', async ({
    page,
    request,
  }) => {
    await useDemoMixer(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    const before = await drums(request)
    const level = before.level === -20 ? -15 : -20
    try {
      await page.goto('/mixing')
      const shown = page.getByTestId(`mixing-strip-${DRUMS}-level`)
      await expect(shown).toHaveText(`${before.level.toFixed(1)} dB`)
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
      await expect(shown).toHaveText(`${level.toFixed(1)} dB`)
      // That write holds the fader by hand: give it back.
      await request.post('/api/mixing/locks/resume', { data: { all: true } })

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
            {
              target: { kind: 'channel', number: 13 },
              param: 'level',
              value: before.level,
            },
          ],
        },
      })
      await request.post('/api/mixing/locks/resume', { data: { all: true } })
    }
  })
})
