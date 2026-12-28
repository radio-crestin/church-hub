import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { removeFakeAgents } from './helpers/fake-agents'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Settings › Mixing (CH-270): Mixing's settings in Church Hub's Settings, as
 * Live Stream's are: an overview of its pages in their groups, each found by
 * the settings search; old links to where they were before; the layout this
 * device keeps; and the AI agents page with Claude Code, Codex and Claude Desktop,
 * and the permission mode of the two Church Hub starts.
 *
 * The default `page` is the super admin (auth.setup.ts).
 */

const PAGES = [
  'devices',
  'console-setup',
  'recordings',
  'effects',
  'stage',
  'people',
  'equipment',
  'agents',
  'playbooks',
  'memory',
  'analysis',
  'layout',
]

const DEFAULT_MODES = { claudeCode: 'accept-edits', codex: 'ask' }

test.describe('Settings › Mixing', () => {
  test.beforeEach(async ({ page }) => {
    removeFakeAgents()
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await request.put('/api/mixing/agents/permissions', { data: DEFAULT_MODES })
  })

  test('an old link to Mixing’s own settings opens their page', async ({
    page,
  }) => {
    for (const [old, now] of [
      ['/mixing?view=settings', '/settings/mixing'],
      ['/mixing?view=settings&section=devices', '/settings/mixing/devices'],
      ['/mixing?view=settings&section=stage', '/settings/mixing/stage'],
      ['/mixing?view=settings&section=nothing', '/settings/mixing'],
      ['/mixing?view=console&part=preferences', '/settings/mixing/devices'],
      ['/settings/mixing/python', '/settings/mixing/analysis'],
      ['/settings/mixing/hearing', '/settings/mixing/analysis'],
    ]) {
      await page.goto(old)
      await expect
        .poll(() => new URL(page.url()).pathname + new URL(page.url()).search)
        .toBe(now)
    }
    // Every page of it opens, with its name.
    for (const id of PAGES) {
      await page.goto(`/settings/mixing/${id}`)
      await expect(page.getByTestId('page-header')).toHaveCount(1)
      await expect(page).toHaveURL(new RegExp(`/settings/mixing/${id}$`))
    }
  })

  test('its pages are in the rail and on its overview, and the search finds them', async ({
    page,
  }) => {
    await page.goto('/settings/mixing')
    await expect(page.getByTestId('settings-overview')).toContainText('Mixing')
    // Far down the rail, it is scrolled to: the menu shows where one is.
    await expect(page.getByTestId('settings-subpage-devices')).toBeInViewport()
    for (const group of [
      'Devices and recording',
      'Band and stage',
      'Agents',
      'This device',
    ])
      await expect(
        page
          .getByTestId('settings-overview')
          .getByRole('heading', { name: group, exact: true }),
      ).toBeVisible()
    for (const id of PAGES) {
      await expect(page.getByTestId(`settings-overview-${id}`)).toBeVisible()
      await expect(page.getByTestId(`settings-subpage-${id}`)).toBeVisible()
    }

    await page.getByTestId('settings-overview-agents').click()
    await expect(page).toHaveURL(/\/settings\/mixing\/agents$/)
    await expect(page.getByTestId('mixing-settings-agents')).toBeVisible()
    await page.getByTestId('settings-subpage-memory').click()
    await expect(page.getByTestId('mixing-memory')).toBeVisible()
    await page.getByTestId('settings-subpage-analysis').click()
    await expect(page.getByTestId('mixing-analysis-python')).toBeVisible()
    await page.getByTestId('settings-back').click()
    await expect(page).toHaveURL(/\/settings\/mixing$/)

    // The search finds a page and a setting on it, and opens it.
    const search = page.getByTestId('settings-search')
    await search.fill('codex')
    const results = page.getByTestId('settings-search-results')
    await expect(results).toContainText('Sound › Mixing › AI agents')
    await results.getByRole('button', { name: /^Codex.*AI agents/ }).click()
    await expect(page).toHaveURL(/\/settings\/mixing\/agents$/)
    await search.fill('strips')
    await results.getByRole('button', { name: /^Strips/ }).click()
    await expect(page).toHaveURL(/\/settings\/mixing\/layout$/)
    await expect(page.locator('[data-search-highlight]')).toHaveText('Strips')
  })

  test('the search finds Mixing’s settings by plain words, and names each in words', async ({
    page,
  }) => {
    await page.goto('/settings/mixing')
    const search = page.getByTestId('settings-search')
    const results = page.getByTestId('settings-search-results')
    for (const [typed, where] of [
      ['console', 'Console setup'],
      ['microphone', 'Equipment'],
      ['headphones', 'Devices'],
      ['ip address', 'Devices'],
      ['find a mixer', 'Devices'],
      ['singers', 'People and bands'],
    ]) {
      await search.fill(typed)
      await expect
        .soft(results, typed)
        .toContainText(`Sound › Mixing › ${where}`)
      // A text missing from the language files shows as its key: "consoleSetup.open".
      await expect.soft(results, typed).not.toContainText(/[a-z]\.[a-z]/i)
    }
  })

  test('a setting is in Settings › Mixing and nowhere in Mixer: terminals from other devices, and allowing plug-ins', async ({
    page,
  }) => {
    await page.goto('/mixing?view=agents')
    await expect(page.getByTestId('mixing-terminals-external')).toBeVisible()
    await expect(page.getByRole('switch')).toHaveCount(0)
    await page.goto('/settings/mixing/agents')
    await expect(
      page.getByRole('switch', { name: 'Terminals from other devices' }),
    ).toBeVisible()

    // Found by the search while plug-ins aren't allowed yet, the page has them.
    await page.getByTestId('settings-search').fill('plug-in')
    await page
      .getByTestId('settings-search-results')
      .getByRole('button', { name: /plug-in/i })
      .first()
      .click()
    await expect(page.getByTestId('settings-panel')).toContainText(
      /allow plug-ins/i,
    )
  })

  test('the layout is kept on this device and the Mixer view follows it', async ({
    page,
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    await page.goto('/settings/mixing/layout')
    await page
      .getByTestId('mixing-strip-size')
      .getByRole('button', { name: 'Tall' })
      .click()
    await page.reload()
    await expect(page.getByTestId('mixing-strip-size')).toHaveAttribute(
      'data-strip-size',
      'tall',
    )
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-desk')).toHaveAttribute(
      'data-strip-size',
      'tall',
    )
    await page.goto('/settings/mixing/layout')
    await page
      .getByTestId('mixing-strip-size')
      .getByRole('button', { name: 'Standard' })
      .click()
    await expect(page.getByTestId('mixing-strip-size')).toHaveAttribute(
      'data-strip-size',
      'standard',
    )
    await request.post('/api/mixing/disconnect')
  })

  test('AI agents: Claude Code, Codex and Claude Desktop, and the permission modes an administrator sets', async ({
    page,
    request,
  }) => {
    await request.put('/api/mixing/agents/permissions', { data: DEFAULT_MODES })
    await page.goto('/settings/mixing/agents')
    for (const agent of ['claude-code', 'codex', 'claude-desktop']) {
      await expect(page.getByTestId(`mixing-agent-${agent}`)).toBeVisible()
    }
    // Nothing installed on this test server: Connect waits for the program.
    await expect(
      page.getByTestId('mixing-agent-codex-installed'),
    ).toHaveAttribute('data-on', 'false')
    await expect(page.getByTestId('mixing-agent-codex-connect')).toBeDisabled()

    const claude = page.getByTestId('mixing-permission-claudeCode')
    const codex = page.getByTestId('mixing-permission-codex')
    await expect(claude).toHaveValue('accept-edits')
    await expect(codex).toHaveValue('ask')
    await expect(
      page.getByTestId('mixing-permission-codex-description'),
    ).toContainText('sandbox')

    await codex.selectOption('full-access')
    await expect(
      page.getByTestId('mixing-permission-codex-description'),
    ).toContainText('without asking')
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/agents/permissions')).json())
            .data.codex,
      )
      .toBe('full-access')
    await page.reload()
    await expect(codex).toHaveValue('full-access')
    await claude.selectOption('plan')
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/agents/permissions')).json())
            .data.claudeCode,
      )
      .toBe('plan')
  })
})
