import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openMixerSettings } from './helpers/open-mixer-settings'
import { openMixingView } from './helpers/open-mixing-view'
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

  test('Add a mixer connects the demo one without leaving Mixer, and the Service and Mixer views show its strips', async ({
    page,
    request,
  }) => {
    await resetPracticeMixer(request)
    await page.goto('/mixing')
    const badge = page.getByTestId('mixing-console-badge')
    await expect(badge).toHaveAttribute('data-state', 'disconnected')
    await expect(page.getByText('No mixer connected')).toBeVisible()

    await page.getByTestId('mixing-add-mixer').click()
    await page.getByTestId('add-mixer-demo').click()
    await expect(page.getByTestId('add-mixer-window')).toHaveCount(0)
    await expect(page).toHaveURL(/\/mixing$/)
    await expect(badge).toHaveAttribute('data-state', 'connected')
    await expect(badge).toContainText('Demo mixer')

    await openMixingView(page, 'service')
    await expect(page).toHaveURL(/view=service/)
    // The named channels and the main mix; not the unnamed ones.
    await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Kick')
    await expect(page.getByTestId(`mixing-strip-${LEAD_VOX}`)).toContainText(
      'Lead Vox',
    )
    await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
    await expect(page.getByTestId('mixing-strip-ch/17')).toHaveCount(0)

    // The Mixer view is the whole desk, in groups that fold.
    await openMixingView(page, 'mixer')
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

  test('Changes lists a change and undoes it, and nothing is held after a hand moves it', async ({
    page,
    request,
  }) => {
    await usePracticeMixer(request)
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
      // Changes sits on the right of the view: the move is there at once.
      await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
      const row = drawer.getByTestId(`mixing-change-${changeId}`)
      await expect(row).toContainText(before.on ? 'On → Muted' : 'Muted → On')
      await row.getByTestId(`mixing-change-${changeId}-select`).click()
      await expect(row.locator('..')).toContainText('Super Admin')

      await row.getByRole('button', { name: /^Undo the change/ }).click()
      await expect.poll(async () => (await leadVox(request)).on).toBe(before.on)
      await expect(row).toContainText('Undone')
      await expect(
        drawer
          .getByTestId(/^mixing-change-\d+$/)
          .filter({ hasText: 'Lead Vox · Mute' })
          .first(),
      ).toContainText(before.on ? 'Muted → On' : 'On → Muted')

      // Muted by hand again, an automatic rule may still move it: nothing is held.
      await page.getByTestId(`mixing-strip-${LEAD_VOX}-mute`).click()
      await expect
        .poll(async () => (await leadVox(request)).on)
        .toBe(!before.on)
      const automatic = await request.post('/api/mixing/test/apply-tracked', {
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
      expect(automatic.ok()).toBe(true)
      await expect.poll(async () => (await leadVox(request)).on).toBe(before.on)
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
    await page.goto('/settings/mixing/devices')
    await expect(page.getByTestId('mixing-settings-devices')).toBeVisible()

    // Nothing answers OSC on the discard port.
    await request.post('/api/mixing/connect', {
      data: { kind: 'x32', host: '127.0.0.1', port: 9 },
    })
    await openMixerSettings(page)
    const connection = page.getByTestId('mixer-connection')
    await expect(connection).toContainText('Nothing answered at this address', {
      timeout: 20_000,
    })
    await openMixingView(page, 'service')
    await expect(page.getByText('The mixer isn’t answering')).toBeVisible()

    await openMixerSettings(page)
    await page.getByTestId('mixer-connection-button').click()
    await expect(connection).toContainText('Not in use')

    // The preacher's channel: one row in Settings; the Mixing pages say nothing of it.
    await usePracticeMixer(request)
    await request.put('/api/mixing/safety', { data: { preacherChannel: null } })
    await page.goto('/settings/mixing/agents')
    await page
      .getByRole('combobox', { name: 'Preacher’s channel' })
      .selectOption({ label: 'Lead Vox (Ch 13)' })
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/safety')).json()).data
            .preacherChannel,
      )
      .toBe(13)
    await openMixingView(page, 'mixer')
    await expect(page.getByTestId(`mixing-strip-${LEAD_VOX}`)).toBeVisible()
    // Only a change it stopped, today or in an earlier run, names it: in Changes.
    await expect(page.getByTestId('mixing-view-panel-mixer')).not.toContainText(
      /preacher/i,
    )
    await expect(
      page.getByTestId('mixing-page').getByLabel(/preacher/i),
    ).toHaveCount(0)
    // It still can't be turned down, and Changes says so where it happened.
    const { level: heard } = await leadVox(request)
    await request.post('/api/mixing/test/apply-tracked', {
      data: {
        source: 'automation',
        reason: 'E2E scene',
        changes: [
          {
            target: { kind: 'channel', number: 13 },
            param: 'level',
            value: heard - 3,
          },
        ],
      },
    })
    await expect(page.getByTestId('mixing-change-group').first()).toContainText(
      'Not made: this is the preacher’s channel',
    )
    expect((await leadVox(request)).level).toBe(heard)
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
    // The sidebar has no Settings for them: the gear in Mixer is their way in.
    await expect(watcher.getByTestId('sidebar-link-settings')).toHaveCount(0)
    await watcher.getByTestId('mixing-open-settings').click()
    await watcher.getByTestId('settings-overview-devices').click()
    await expect(watcher.getByTestId('mixing-setup-locked')).toBeVisible()
    await expect(watcher.getByTestId('mixers-list')).toBeVisible()
    await expect(watcher.getByTestId('mixers-add')).toHaveCount(0)
    await expect(watcher.getByRole('button', { name: 'Connect' })).toHaveCount(
      0,
    )
    // Settings has only Mixing for them: neither the rail nor an address opens more.
    await expect(
      watcher.getByTestId('settings-subpages-toggle-mixing'),
    ).toBeVisible()
    await expect(watcher.getByRole('link', { name: 'Appearance' })).toHaveCount(
      0,
    )
    await watcher.goto('/settings/users')
    await expect(watcher).not.toHaveURL(/settings\/users/)
    await watcher.context().close()
  })
})
