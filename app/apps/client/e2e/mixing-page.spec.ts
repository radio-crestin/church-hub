import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * The Mixing page (features/mixing) against the practice mixer: the menu
 * item follows mixing.view, Settings connects and disconnects, and the strips'
 * faders and mutes reach the console. The default `page` and `request` are
 * the super admin's.
 */

interface Strip {
  id: string
  on: boolean
  level: number
}

const LEAD_VOX = 'ch/13'

async function leadVox(request: APIRequestContext): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  return channels.find((strip) => strip.id === LEAD_VOX) as Strip
}

/** Removes the default mix and every override, so a test starts with none. */
async function clearMixes(request: APIRequestContext) {
  const res = await request.get('/api/mixing/mixes')
  expect(res.status()).toBe(200)
  const layers = (await res.json()).data as { scope: string; key: string }[]
  for (const { scope, key } of layers) {
    const path =
      scope === 'default' ? 'default' : `${scope}/${encodeURIComponent(key)}`
    await request.delete(`/api/mixing/mixes/${path}`)
  }
}

async function usePracticeMixer(request: APIRequestContext) {
  const res = await connectFreshPracticeMixer(request)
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

  test('the menu has Mixing in Tools only for who may see the mixer', async ({
    browser,
    page,
    request,
  }) => {
    await page.goto('/songs')
    const tools = page
      .getByTestId('main-sidebar')
      .getByRole('region', { name: 'Tools' })
    await expect(tools.getByTestId('sidebar-link-mixing')).toBeVisible({
      timeout: 15_000,
    })
    await tools.getByTestId('sidebar-link-mixing').click()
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

  // The workspace has a phone layout (mixing-workspace.spec.ts), so a phone's
  // menu lists Mixing like any other page.
  test('on a phone the menu lists Mixing, and it opens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/songs')
    await page.getByTestId('phone-menu-button').click()
    await expect(page.getByTestId('sidebar-link-songs')).toBeVisible()
    await page.getByTestId('sidebar-link-mixing').click()
    await expect(page).toHaveURL(/\/mixing/)
    await expect(page.getByTestId('mixing-page')).toBeVisible()
  })

  test('Settings connects the practice mixer, and the Service and Mixer views show its strips', async ({
    page,
    request,
  }) => {
    await resetPracticeMixer(request)
    await page.goto('/mixing')
    const badge = page.getByTestId('mixing-console-badge')
    await expect(badge).toHaveAttribute('data-state', 'disconnected')
    await expect(page.getByText('No mixer connected')).toBeVisible()

    await page.getByTestId('mixing-open-setup').click()
    await expect(page).toHaveURL(/view=settings/)
    await expect(
      page.getByTestId('sidebar-mixing-view-settings'),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByTestId('mixing-use-practice').click()
    await expect(badge).toHaveAttribute('data-state', 'connected')
    await expect(badge).toContainText('practice')
    await expect(page.getByTestId('mixing-use-practice')).toBeDisabled()
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'Practice mixer',
    )

    await page.getByTestId('sidebar-mixing-view-service').click()
    await expect(page).toHaveURL(/view=service/)
    // The named channels and the main mix; not the unnamed ones.
    await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Kick')
    await expect(page.getByTestId(`mixing-strip-${LEAD_VOX}`)).toContainText(
      'Lead Vox',
    )
    await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
    await expect(page.getByTestId('mixing-strip-ch/17')).toHaveCount(0)

    // The Mixer view is the whole desk, in groups that fold.
    await page.getByTestId('sidebar-mixing-view-mixer').click()
    await expect(page).not.toHaveURL(/view=/)
    await expect(page.getByTestId('mixing-strip-ch/32')).toBeAttached()
    await expect(page.getByTestId('mixing-strip-bus/01')).toContainText(
      'Mon Vox',
    )
    await expect(page.getByTestId('mixing-strip-dca/1')).toBeAttached()
    await page.getByRole('button', { name: 'Fold Inputs' }).click()
    await expect(page.getByTestId('mixing-strip-ch/01')).toHaveCount(0)
    await expect(page.getByTestId('mixing-group-channels')).toHaveAttribute(
      'data-folded',
      'true',
    )
    await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
    await page.getByRole('button', { name: 'Unfold Inputs' }).click()
    await expect(page.getByTestId('mixing-strip-ch/01')).toBeAttached()
  })

  test('a fader and a mute reach the mixer, from the keyboard and the mouse', async ({
    page,
    request,
  }) => {
    await usePracticeMixer(request)
    const before = await leadVox(request)
    try {
      await page.goto('/mixing')
      const fader = page.getByTestId(`mixing-strip-${LEAD_VOX}-fader`)
      const level = page.getByTestId(`mixing-strip-${LEAD_VOX}-level`)
      await expect(fader).toHaveAttribute('role', 'slider')

      await fader.focus()
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
      await expect
        .poll(async () => (await leadVox(request)).level)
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
        .poll(async () => (await leadVox(request)).level)
        .toBeGreaterThan(before.level - 3)

      const mute = page.getByTestId(`mixing-strip-${LEAD_VOX}-mute`)
      await expect(mute).toHaveAttribute('aria-pressed', String(!before.on))
      await mute.click()
      await expect(mute).toHaveAttribute('aria-pressed', String(before.on))
      await expect
        .poll(async () => (await leadVox(request)).on)
        .toBe(!before.on)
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
    await usePracticeMixer(request)
    const before = await leadVox(request)
    const level = before.level === -20 ? -15 : -20
    try {
      await page.goto('/mixing')
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-level`),
      ).toHaveText(`${before.level.toFixed(1)} dB`)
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
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-level`),
      ).toHaveText(`${level.toFixed(1)} dB`)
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

  test('Changes lists a change, undoes it, and resumes what is held', async ({
    page,
    request,
  }) => {
    await usePracticeMixer(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    const before = await leadVox(request)
    try {
      await page.goto('/mixing')
      const drawer = page.getByTestId('mixing-changes')

      const newestChange = async () => {
        const res = await request.get('/api/mixing/changes?limit=1')
        return (await res.json()).data.changes[0] ?? { id: 0 }
      }
      const lastId = (await newestChange()).id as number
      await page.getByTestId(`mixing-strip-${LEAD_VOX}-mute`).click()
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
      // The operator's own move is held by hand: automation leaves it alone.
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-resume`),
      ).toBeVisible()
      // Changes sits on the right of the view: the move is there at once.
      await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
      const row = drawer.getByTestId(`mixing-change-${changeId}`)
      await expect(row).toContainText(before.on ? 'On → Muted' : 'Muted → On')
      await expect(row.locator('..').locator('..')).toContainText('Super Admin')

      const lock = page.getByTestId('mixing-lock-channel:13:on')
      await expect(lock).toContainText('Lead Vox · Mute')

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
      await expect.poll(async () => (await leadVox(request)).on).toBe(before.on)
      await expect(row).toContainText('Undone')
      await expect(
        drawer
          .getByTestId(/^mixing-change-\d+$/)
          .filter({ hasText: 'Lead Vox · Mute' })
          .first(),
      ).toContainText(before.on ? 'Muted → On' : 'On → Muted')
      await expect(
        drawer.getByTestId('mixing-change-group').first(),
      ).toContainText('Undo')

      await lock.getByRole('button', { name: 'Resume' }).click()
      await expect(lock).toHaveCount(0)
      await page.keyboard.press('1')
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-resume`),
      ).toHaveCount(0)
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

  test('Mixes saves the mixer as the default, and a song override of only what differs', async ({
    page,
    request,
  }) => {
    await usePracticeMixer(request)
    await clearMixes(request)
    await request.put('/api/mixing/following', { data: { following: false } })
    const before = await leadVox(request)
    const title = `E2E Mixing song ${Date.now()}`
    const song = await request.post('/api/songs', {
      data: { title, slides: [{ content: 'Aleluia', sortOrder: 0 }] },
    })
    expect(song.status()).toBe(201)
    const songId = (await song.json()).data.id as number
    try {
      await page.goto('/mixing?view=service&layer=default')
      const panel = page.getByTestId('mixing-overrides')
      await expect(panel).toContainText('The default mix sets nothing yet')
      await page.getByTestId('mixing-capture-default').click()
      await expect(page.getByTestId('mixing-layer-default-')).toContainText(
        /\d+ mutes, \d+ faders/,
      )
      await expect(
        panel.getByTestId('mixing-override-row').first(),
      ).toBeVisible()

      // The tech sets the mixer for the song, then overrides only that.
      const level = before.level === -12 ? -15 : -12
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
      await page.getByTestId('mixing-add-song-override').click()
      await page.getByTestId('song-picker-search').fill(title)
      await page
        .getByTestId('song-picker-row')
        .filter({ hasText: title })
        .click()
      await expect(page).toHaveURL(new RegExp(`layer=song%3A${songId}`))
      await expect(panel).toContainText(
        'Nothing overridden: this song uses the default mix.',
      )
      await page.getByTestId('mixing-add-differences').click()
      const rows = panel.getByTestId('mixing-override-row')
      await expect(rows).toHaveCount(1)
      await expect(panel).toContainText('Lead Vox')
      await expect(rows.first()).toContainText('Fader')
      await expect(rows.first()).toContainText(
        `Default: ${before.level.toFixed(1)} dB`,
      )
      await expect(rows.first().getByRole('textbox')).toHaveValue(String(level))
      await expect(
        page.getByTestId(`mixing-layer-song-${songId}`),
      ).toContainText('1 fader')
      await expect
        .poll(async () => {
          const layers = (await (await request.get('/api/mixing/mixes')).json())
            .data as { scope: string; values: unknown[] }[]
          return layers.find((layer) => layer.scope === 'song')?.values
        })
        .toEqual([
          {
            target: { kind: 'channel', number: 13 },
            param: 'level',
            value: level,
          },
        ])

      // Following can be paused and resumed from the state bar.
      const bar = page.getByTestId('mixing-state-bar')
      await expect(bar).toHaveAttribute('data-follow', 'paused')
      await page.getByTestId('mixing-follow-toggle').click()
      await expect(bar).toHaveAttribute('data-follow', 'following')
      await expect(bar).toContainText('Following the service')
      await page.getByTestId('mixing-follow-toggle').click()
      await expect(bar).toHaveAttribute('data-follow', 'paused')

      // Deleting the song keeps its override; the open page hears it.
      const deleted = await request.delete(`/api/songs/${songId}`)
      expect(deleted.ok()).toBe(true)
      await expect(
        page.getByTestId(`mixing-layer-song-${songId}`),
      ).toContainText('Song deleted · 1 fader')

      // Removing the override leaves the default.
      await page.getByTestId('mixing-remove-layer').click()
      await expect(panel).toContainText('Nothing overridden')
      await expect
        .poll(async () => {
          const layers = (await (await request.get('/api/mixing/mixes')).json())
            .data as { scope: string }[]
          return layers.map((layer) => layer.scope)
        })
        .toEqual(['default'])
    } finally {
      await clearMixes(request)
      await request.put('/api/mixing/following', { data: { following: true } })
      await request.delete(`/api/songs/${songId}`)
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
      await request.post('/api/mixing/locks/resume', { data: { all: true } })
    }
  })

  test('a scene overrides only the two mutes chosen, and the sidebar lists exactly those', async ({
    page,
    request,
  }) => {
    await usePracticeMixer(request)
    await clearMixes(request)
    await request.put('/api/mixing/following', { data: { following: false } })
    const sceneName = `E2E Predica ${Date.now()}`
    const created = await request.post('/api/livestream/obs/scenes', {
      data: { sceneName },
    })
    expect(created.ok()).toBe(true)
    const sceneId = (await created.json()).data.id as number
    const capture = await request.post('/api/mixing/mixes/default/capture', {
      data: {},
    })
    expect(capture.ok()).toBe(true)
    const defaultCount = (await capture.json()).data.values.length as number
    const sceneLayer = async () => {
      const layers = (await (await request.get('/api/mixing/mixes')).json())
        .data as { scope: string; key: string; values: unknown[] }[]
      return layers.find(
        (layer) => layer.scope === 'scene' && layer.key === sceneName,
      )?.values
    }
    try {
      await page.goto('/mixing?view=service&layer=default')
      await page.getByRole('button', { name: 'A scene' }).click()
      await page.locator('#mixing-override-scene').selectOption(sceneName)
      await page.getByRole('button', { name: 'Add', exact: true }).click()
      const panel = page.getByTestId('mixing-overrides')
      await expect(panel).toContainText(
        'Nothing overridden: this scene uses the default mix.',
      )

      await page.getByRole('button', { name: 'Add BV 1’s Mute' }).click()
      await expect(panel.getByTestId('mixing-override-row')).toHaveCount(1)
      await page.getByRole('button', { name: 'Add BV 2’s Mute' }).click()
      const rows = panel.getByTestId('mixing-override-row')
      await expect(rows).toHaveCount(2)
      await expect(panel.getByRole('region', { name: 'BV 1' })).toContainText(
        'Default: On',
      )
      await expect(
        page.getByTestId(`mixing-layer-scene-${sceneName}`),
      ).toContainText('2 mutes')
      // Mute BV 1 in this scene.
      await panel
        .getByRole('region', { name: 'BV 1' })
        .getByRole('button', { name: 'Muted' })
        .click()
      await expect.poll(sceneLayer).toEqual([
        { target: { kind: 'channel', number: 14 }, param: 'on', value: false },
        { target: { kind: 'channel', number: 15 }, param: 'on', value: true },
      ])

      await panel.getByRole('button', { name: 'Remove BV 2 · Mute' }).click()
      await expect(rows).toHaveCount(1)
      await expect.poll(sceneLayer).toEqual([
        {
          target: { kind: 'channel', number: 14 },
          param: 'on',
          value: false,
        },
      ])
      // The default mix still sets everything else.
      const layers = (await (await request.get('/api/mixing/mixes')).json())
        .data as { scope: string; values: unknown[] }[]
      expect(
        layers.find((layer) => layer.scope === 'default')?.values,
      ).toHaveLength(defaultCount)

      // Deleting the scene keeps its override; the open page hears it.
      await request.delete(`/api/livestream/obs/scenes/${sceneId}`)
      await expect(
        page.getByTestId(`mixing-layer-scene-${sceneName}`),
      ).toContainText('Scene deleted · 1 mute')

      // The default is the mix in charge with no scene on; the bar opens it.
      await request.put('/api/mixing/following', { data: { following: true } })
      await page.getByTestId('mixing-mix-in-charge').click()
      await expect(page).toHaveURL(/layer=default/)
      await expect(panel).toContainText('What the default sets')
    } finally {
      await clearMixes(request)
      await request.put('/api/mixing/following', { data: { following: true } })
      await request.delete(`/api/livestream/obs/scenes/${sceneId}`)
    }
  })

  test('Settings says when a mixer does not answer, and who may set it up', async ({
    browser,
    page,
    request,
  }) => {
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing?view=settings')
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
    const badge = page.getByTestId('mixing-console-badge')
    await expect(badge).toHaveAttribute('data-state', 'reconnecting', {
      timeout: 20_000,
    })
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'Mixer not answering',
    )
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'Nothing answered at this address',
    )
    await page.getByTestId('sidebar-mixing-view-service').click()
    await expect(page.getByText('The mixer isn’t answering')).toBeVisible()

    await page.getByTestId('sidebar-mixing-view-settings').click()
    await page.getByTestId('mixing-disconnect').click()
    await expect(badge).toHaveAttribute('data-state', 'disconnected')

    // The preacher's channel: chosen in Settings › Safety, the Service view stops asking.
    await usePracticeMixer(request)
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })
    await page.goto('/mixing?view=service')
    await expect(page.getByTestId('mixing-no-preacher')).toBeVisible()
    await page
      .getByTestId('mixing-no-preacher')
      .getByRole('button', { name: 'Choose' })
      .click()
    await expect(page).toHaveURL(/section=safety/)
    await page
      .getByTestId('mixing-preacher-channel')
      .getByRole('combobox')
      .selectOption({ label: 'Lead Vox (Ch 13)' })
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/safety')).json()).data
            .preacherChannel,
      )
      .toBe(13)
    await expect(page.getByTestId('mixing-safety')).toHaveAttribute(
      'data-protected',
      'true',
    )
    await page.getByTestId('sidebar-mixing-view-service').click()
    await expect(
      page
        .getByTestId(`mixing-strip-${LEAD_VOX}`)
        .getByRole('img', { name: 'Preacher’s channel, protected' }),
    ).toBeVisible()
    await expect(page.getByTestId('mixing-no-preacher')).toHaveCount(0)
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })

    // Someone who may watch but not set up or change the mixer.
    await usePracticeMixer(request)
    const watcher = await pageAs(browser, page, request, ['mixing.view'])
    await watcher.goto('/mixing')
    await expect(watcher.getByTestId('mixing-view-only-notice')).toBeVisible()
    await expect(
      watcher.getByTestId(`mixing-strip-${LEAD_VOX}-mute`),
    ).toBeDisabled()
    await expect(
      watcher.getByTestId(`mixing-strip-${LEAD_VOX}-fader`),
    ).toHaveAttribute('aria-disabled', 'true')
    // Ctrl+Z does nothing for them either: there is a change to undo, but no request goes out.
    const was = await leadVox(request)
    await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'channel', number: 13 },
            param: 'on',
            value: !was.on,
          },
          {
            target: { kind: 'channel', number: 13 },
            param: 'on',
            value: was.on,
          },
        ],
      },
    })
    const undos: string[] = []
    watcher.on('request', (req) => {
      if (/\/api\/mixing\/changes\/.*\/undo/.test(req.url()))
        undos.push(req.url())
    })
    await expect(watcher.getByTestId('mixing-undo')).toHaveAccessibleName(
      /^Undo /,
    )
    await expect(watcher.getByTestId('mixing-undo')).toBeDisabled()
    await watcher.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    )
    await watcher.keyboard.press('ControlOrMeta+KeyZ')
    // A key handled after it: had Ctrl+Z sent an undo, it would have gone out by now.
    await watcher.keyboard.press('2')
    await expect(watcher).toHaveURL(/view=service/)
    expect(undos).toEqual([])
    await watcher.goto('/mixing?view=settings')
    await expect(watcher.getByTestId('mixing-setup-locked')).toBeVisible()
    await expect(watcher.getByTestId('mixing-disconnect')).toHaveCount(0)
    await expect(watcher.getByTestId('mixing-search-network')).toBeDisabled()
    await watcher.context().close()
  })
})
