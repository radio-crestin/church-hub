import {
  type APIRequestContext,
  expect,
  type Page,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The agent pane, laid out for what matters now (CH-312): its sections (the
 * agents' proposals, the Sunday's playbooks, what agents changed, the pages they made) fold shut,
 * move up or down, to the bottom half or the top one, hide and come back,
 * by the user's hand or an agent's call (agent_pane_set_layout), which the
 * page on screen follows at once; the layout stays after a reload.
 */

/** A request context that calls the tools as an agent on this computer would. */
async function asAgent(request: APIRequestContext) {
  const res = await request.get('/api/mixing/agents/connection')
  expect(res.status()).toBe(200)
  const { token } = (await res.json()).data as { token: string }
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${token}`,
      'X-Church-Hub-Agent': 'claude-code',
    },
  })
}

async function tool(request: APIRequestContext, name: string, input: object) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}

/** The sections a half of the pane shows, in order. */
function sectionsIn(page: Page, place: 'top' | 'bottom') {
  return page
    .getByTestId(`mixing-agent-${place}`)
    .locator('section[data-testid^="mixing-agent-section-"]')
}

async function arrange(page: Page, id: string, action: string) {
  await page.getByTestId(`mixing-agent-section-${id}-menu`).click()
  await page.getByTestId(`mixing-agent-section-${id}-${action}`).click()
}

test.describe('Mixing: the agent pane laid out by the user or an agent', () => {
  test.beforeEach(async ({ page, request }) => {
    await tool(request, 'agent_pane_set_layout', { reset: true })
    await setAppLanguage(page, 'en')
  })
  test.afterEach(async ({ request }) => {
    await tool(request, 'agent_pane_set_layout', { reset: true })
  })

  test('the user folds, moves, splits and hides sections, and the layout stays', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const toggle = page.getByTestId('mixing-pane-toggle-agent')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }

    // By default: the agents' proposals (what waits on the person) and the
    // Sunday on top, the agents' changes below them in a half of their own,
    // the pages collapsed under them.
    await expect(sectionsIn(page, 'top')).toHaveCount(2)
    await expect(sectionsIn(page, 'top').nth(0)).toHaveAttribute(
      'data-testid',
      'mixing-agent-section-proposals',
    )
    await expect(sectionsIn(page, 'top').nth(1)).toHaveAttribute(
      'data-testid',
      'mixing-agent-section-playbooks',
    )
    await expect(sectionsIn(page, 'bottom')).toHaveCount(2)
    await expect(sectionsIn(page, 'bottom').nth(0)).toHaveAttribute(
      'data-testid',
      'mixing-agent-section-changes',
    )
    await expect(page.getByTestId('mixing-sunday')).toBeVisible()
    await expect(page.getByTestId('mixing-agent-changes')).toBeVisible()
    await expect(
      page.getByTestId('mixing-agent-section-pages-toggle'),
    ).toHaveAttribute('aria-expanded', 'false')

    // Folding the Sunday leaves one line: the playbook to go on with, and how far it is.
    await page.getByTestId('mixing-agent-section-playbooks-toggle').click()
    await expect(page.getByTestId('mixing-sunday')).toHaveCount(0)
    await expect(page.getByTestId('mixing-sunday-summary')).toHaveText(
      /\d+ \/ \d+/,
    )

    // The changes move up into the top half, then to its top.
    await arrange(page, 'changes', 'toTop')
    await expect(sectionsIn(page, 'top')).toHaveCount(3)
    await arrange(page, 'changes', 'moveUp')
    await arrange(page, 'changes', 'moveUp')
    await expect(sectionsIn(page, 'top').nth(0)).toHaveAttribute(
      'data-testid',
      'mixing-agent-section-changes',
    )

    // Hidden, the pages leave the pane, with Show to bring them back.
    await arrange(page, 'pages', 'hide')
    await expect(page.getByTestId('mixing-agent-section-pages')).toHaveCount(0)
    await expect(page.getByTestId('mixing-agent-bottom')).toHaveCount(0)
    await expect(page.getByTestId('mixing-agent-show-pages')).toBeVisible()

    // The layout is saved on this computer: a reload shows it as it was left.
    await page.reload()
    await expect(sectionsIn(page, 'top').nth(0)).toHaveAttribute(
      'data-testid',
      'mixing-agent-section-changes',
    )
    await expect(
      page.getByTestId('mixing-agent-section-playbooks-toggle'),
    ).toHaveAttribute('aria-expanded', 'false')
    await page.getByTestId('mixing-agent-show-pages').click()
    await expect(page.getByTestId('mixing-agent-section-pages')).toBeVisible()
    await expect(page.getByTestId('mixing-agent-hidden')).toHaveCount(0)

    // The first one can't move further up.
    await page.getByTestId('mixing-agent-section-changes-menu').click()
    await expect(
      page.getByTestId('mixing-agent-section-changes-moveUp'),
    ).toBeDisabled()
    await page.keyboard.press('Escape')

    // Default layout puts it all back.
    await arrange(page, 'pages', 'reset')
    await expect(sectionsIn(page, 'top')).toHaveCount(2)
    await expect(page.getByTestId('mixing-sunday')).toBeVisible()
  })

  test('an agent lays the pane out and the page on screen follows at once', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    const toggle = page.getByTestId('mixing-pane-toggle-agent')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    await expect(page.getByTestId('mixing-sunday')).toBeVisible()

    const agent = await asAgent(request)
    try {
      const read = await tool(agent, 'agent_pane_layout', {})
      expect(read.sections.map((s: { id: string }) => s.id)).toEqual([
        'proposals',
        'playbooks',
        'changes',
        'pages',
      ])

      // During the service: the Sunday collapsed in the bottom half, the
      // changes open on top, the pages hidden.
      const set = await tool(agent, 'agent_pane_set_layout', {
        sections: [
          { id: 'changes', place: 'top', open: true },
          { id: 'playbooks', place: 'bottom', open: false },
          { id: 'pages', shown: false },
        ],
        order: ['changes', 'playbooks'],
      })
      expect(set.sections).toEqual([
        { id: 'changes', place: 'top', open: true, shown: true },
        { id: 'playbooks', place: 'bottom', open: false, shown: true },
        { id: 'proposals', place: 'top', open: true, shown: true },
        { id: 'pages', place: 'bottom', open: false, shown: false },
      ])

      // No reload: the mixing_changed ping brings it.
      await expect(sectionsIn(page, 'top').nth(0)).toHaveAttribute(
        'data-testid',
        'mixing-agent-section-changes',
      )
      await expect(sectionsIn(page, 'bottom')).toHaveAttribute(
        'data-testid',
        'mixing-agent-section-playbooks',
      )
      await expect(page.getByTestId('mixing-sunday')).toHaveCount(0)
      await expect(page.getByTestId('mixing-agent-show-pages')).toBeVisible()
    } finally {
      await agent.dispose()
    }
  })
})
