import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { removeFakeAgents, writeFakeAgentConfig } from './helpers/fake-agents'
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

const DEFAULT_MODES = { claudeCode: 'ask', codex: 'ask' }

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
    await expect(claude).toHaveValue('ask')
    await expect(codex).toHaveValue('ask')
    await expect(
      page.getByTestId('mixing-permission-codex-description'),
    ).toContainText('waits for Allow, Allow always or Deny')

    // A person's own rule in Codex's settings wins over ours, so its terminal is held back, and that is said.
    const note = page.getByTestId('mixing-permission-codex-note')
    await expect(note).toHaveCount(0)
    writeFakeAgentConfig('codex', "approval_policy = 'on-request'\n")
    try {
      await page.reload()
      await expect(note).toContainText('in Terminal it runs no commands')
    } finally {
      removeFakeAgents()
    }

    await codex.selectOption('free')
    await expect(note).toHaveCount(0)
    await expect(
      page.getByTestId('mixing-permission-codex-description'),
    ).toContainText('Runs every command at once')
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/agents/permissions')).json())
            .data.codex,
      )
      .toBe('free')
    await page.reload()
    await expect(codex).toHaveValue('free')
    await claude.selectOption('off')
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/agents/permissions')).json())
            .data.claudeCode,
      )
      .toBe('off')
  })
  test('who reaches the terminals from other devices is set here, on by default, and no longer in Mixing › Agents', async ({
    page,
    request,
  }) => {
    const otherDevices = async () =>
      (await (await request.get('/api/mixing/terminals')).json()).data
        .otherDevices
    await page.goto('/settings/mixing/agents')
    const row = page.getByTestId('mixing-terminals-other-devices')
    await expect(row).toBeVisible()
    await expect(row).toHaveAttribute('aria-checked', 'true')
    try {
      await row.click()
      await expect(row).toHaveAttribute('aria-checked', 'false')
      await expect.poll(otherDevices).toBe(false)
      await page.reload()
      await expect(row).toHaveAttribute('aria-checked', 'false')
      await row.click()
      await expect.poll(otherDevices).toBe(true)
    } finally {
      await request.put('/api/mixing/terminals/settings', {
        data: { otherDevices: true },
      })
    }

    await page.goto('/mixing?view=agents')
    await expect(page.getByTestId('mixing-terminals-row')).toBeVisible()
    await expect(row).toHaveCount(0)
  })
})
