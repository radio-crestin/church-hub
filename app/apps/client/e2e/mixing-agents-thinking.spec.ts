import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  fakeAgentCalls,
  fakeClaudeTerminal,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'
import { openAgent } from './helpers/open-agent'

/**
 * How much an agent thinks (CH-413): High until someone chooses. The menu
 * beside Conversation / Terminal changes the agent on screen, and
 * Settings › Mixing › AI agents what a new one starts with. The stand-ins say
 * the level they were given; the real programs never run.
 */

const DEFAULTS = { 'claude-code': 'high', codex: 'high' }

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** Asks the agent on screen how much it thinks, and waits for what it says. */
async function expectSaysEffort(page: Page, level: string, nth: number) {
  await page.getByTestId('mixing-conversation-input').fill('what effort?')
  await page.getByTestId('mixing-conversation-send').click()
  await expect(page.getByTestId('mixing-conversation-end')).toHaveCount(nth)
  await expect(page.getByText(`Effort: ${level}`)).toBeVisible()
}

async function choose(page: Page, level: string) {
  await page.getByTestId('mixing-thinking').click()
  await page.getByTestId(`mixing-thinking-${level}`).click()
}

test.describe('Mixing › Agents: how much an agent thinks', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    await closeAll(request)
    removeFakeAgents()
    installFakeAgent('claude')
    installFakeAgent('codex')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    await request.put('/api/mixing/agents/thinking', { data: DEFAULTS })
    removeFakeAgents()
  })

  test.beforeEach(async ({ page, request }) => {
    await closeAll(request)
    await request.put('/api/mixing/agents/thinking', { data: DEFAULTS })
    await setAppLanguage(page, 'en')
  })

  for (const [agent, program] of [
    ['claude-code', 'claude'],
    ['codex', 'codex'],
  ] as const) {
    test(`a conversation with ${agent} starts on High and takes another level without starting again`, async ({
      page,
    }) => {
      await openAgent(page, agent)
      const menu = page.getByTestId('mixing-thinking')
      await expect(menu).toHaveText('High')
      await expectSaysEffort(page, 'high', 1)
      const starts = fakeAgentCalls(program).length

      await choose(page, 'low')
      await expect(menu).toHaveText('Low')
      await expect(page.getByTestId('mixing-thinking-confirm')).toBeHidden()
      await expectSaysEffort(page, 'low', 2)
      expect(fakeAgentCalls(program)).toHaveLength(starts)

      // Its terminal goes on at the level it had.
      await page.getByTestId('mixing-session-mode-terminal').click()
      await expect(page.getByTestId('mixing-terminal')).toBeVisible()
      await expect(menu).toHaveText('Low')
      await expect.poll(() => fakeAgentCalls(program).length).toBe(starts + 1)
      expect(fakeAgentCalls(program).at(-1)).toMatch(
        agent === 'codex'
          ? /^resume .* -c model_reasoning_effort='low'$/
          : / --effort low --resume /,
      )
    })
  }

  test('a terminal asks before it starts again with another level, and says when Codex would forget the talk', async ({
    page,
    request,
  }) => {
    // Real ones run until they are closed.
    installFakeAgent('claude', { endsSlowly: true })
    installFakeAgent('codex', { endsSlowly: true })
    const before = fakeAgentCalls('claude').length
    await openAgent(page, 'claude-code', 'terminal')
    await expect(page.getByTestId('mixing-terminal')).toBeVisible()
    await expect.poll(() => fakeAgentCalls('claude').length).toBe(before + 1)
    expect(fakeAgentCalls('claude').at(-1)).toContain(' --effort high ')

    const confirm = page.getByTestId('mixing-thinking-confirm')
    await choose(page, 'max')
    await expect(confirm).toContainText('goes on with the same conversation')
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByTestId('mixing-thinking')).toHaveText('High')
    expect(fakeAgentCalls('claude')).toHaveLength(before + 1)

    await choose(page, 'max')
    await confirm.getByRole('button', { name: 'Start again' }).click()
    await expect(page.getByTestId('mixing-thinking')).toHaveText('Maximum')
    await expect.poll(() => fakeAgentCalls('claude').length).toBe(before + 2)
    expect(fakeAgentCalls('claude').at(-1)).toContain(' --effort max ')

    await closeAll(request)
    await openAgent(page, 'codex', 'terminal')
    await expect(page.getByTestId('mixing-thinking')).toHaveText('High')
    await page.getByTestId('mixing-thinking').click()
    // Not every Codex model has it.
    await expect(page.getByTestId('mixing-thinking-xhigh')).toBeVisible()
    await expect(page.getByTestId('mixing-thinking-max')).toHaveCount(0)
    await page.getByTestId('mixing-thinking-medium').click()
    await expect(confirm).toContainText('Codex would forget')
    installFakeAgent('claude')
    installFakeAgent('codex')
  })

  test('Claude Code on its own terminal: a level typed there shows here, and after /clear it goes on with the new talk', async ({
    page,
    request,
  }) => {
    test.skip(process.platform === 'win32', 'the stand-in is a Unix script')
    installFakeAgent('claude', { talks: true })
    try {
      await openAgent(page, 'claude-code', 'terminal')
      const terminal = page.getByTestId('mixing-terminal')
      await expect.poll(fakeClaudeTerminal).toEqual(['ready'])
      const type = async (text: string, answer: string) => {
        await terminal.click()
        await page.keyboard.type(text)
        await page.keyboard.press('Enter')
        await expect.poll(() => fakeClaudeTerminal().at(-1)).toBe(answer)
      }
      await type('first words', 'first words: hook 204')
      await type('/clear', 'cleared')
      await type('/effort medium', 'effort is medium')
      await type('second talk', 'second talk: hook 204')
      const menu = page.getByTestId('mixing-thinking')
      await expect(menu).toHaveText('Medium')

      // The other view goes on with what was on screen, at that level.
      await page.getByTestId('mixing-session-mode-conversation').click()
      await expect(page.getByTestId('mixing-conversation-user')).toHaveText([
        'second talk',
      ])
      await expect(menu).toHaveText('Medium')
      await expect
        .poll(() => fakeAgentCalls('claude').at(-1))
        .toMatch(/ --effort medium --resume .* stream-json/)
    } finally {
      installFakeAgent('claude')
    }
    // Only a running session's own agent says how it is.
    const res = await request.post('/api/mixing/agents/session', {
      data: { effort: { level: 'low' } },
    })
    expect(res.status()).toBe(403)
  })

  test('a message to Codex right after its terminal, while its thread comes back, is answered', async ({
    page,
  }) => {
    await openAgent(page, 'codex')
    await expectSaysEffort(page, 'high', 1)
    await page.getByTestId('mixing-session-mode-terminal').click()
    await expect(page.getByTestId('mixing-terminal')).toBeVisible()
    await page.getByTestId('mixing-session-mode-conversation').click()
    // What was said before its terminal isn't shown again.
    await expectSaysEffort(page, 'high', 1)
    await expect(page.getByText('thread not found')).toHaveCount(0)
  })

  test('on a phone the level is in words and the open tab is whole, also with others open', async ({
    page,
    request,
  }) => {
    for (const agent of ['claude-code', 'codex', 'claude-code']) {
      await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'conversation' },
      })
    }
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/mixing?view=agents')
    await expect(page.getByTestId('mixing-thinking')).toHaveText('High')
    const strip = page.getByTestId('mixing-terminal-sessions')
    for (const tab of await strip.getByRole('tab').all()) {
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await expect(tab).toBeInViewport({ ratio: 1 })
      const id = (await tab.getAttribute('data-testid'))?.split('-').at(-1)
      await expect(
        page.getByTestId(`mixing-terminal-close-${id}`),
      ).toBeInViewport({ ratio: 1 })
    }
  })

  test('Settings say when the levels could not be loaded', async ({ page }) => {
    await page.route('**/api/mixing/agents/thinking', (route) =>
      route.fulfill({ status: 500, json: { error: 'no' } }),
    )
    await page.goto('/settings/mixing/agents')
    const section = page.getByTestId('mixing-agent-thinking')
    await expect(section).toContainText('Couldn’t load', { timeout: 30_000 })
    await expect(section).not.toContainText('save')
  })

  test('the menu says it is for this agent only, and leads to what new ones start with, which Settings search finds too', async ({
    page,
  }) => {
    await openAgent(page, 'claude-code')
    await page.getByTestId('mixing-thinking').click()
    const newAgents = page.getByTestId('mixing-thinking-new-agents')
    await expect(newAgents).toContainText('only for the agent you see')
    await newAgents.click()
    await expect(
      page.getByTestId('mixing-thinking-claude-code'),
    ).toBeInViewport()

    await page.goto('/settings')
    for (const words of ['effort', 'agents think']) {
      await page.getByTestId('settings-search').fill(words)
      await expect(
        page.getByTestId('settings-search-results'),
        words,
      ).toContainText('AI agents')
    }
  })

  test('Settings choose what a new agent starts with; one already open keeps its own', async ({
    page,
    request,
  }) => {
    const start = async (agent: string) => {
      const res = await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'conversation' },
      })
      expect(res.status(), await res.text()).toBe(201)
      return (await res.json()).data as { id: string; thinking: string }
    }
    const open = await start('claude-code')
    expect(open.thinking).toBe('high')

    await page.goto('/settings/mixing/agents')
    const claude = page.getByTestId('mixing-thinking-claude-code')
    await expect(claude).toHaveValue('high')
    await expect(page.getByTestId('mixing-thinking-codex')).toHaveValue('high')
    await claude.selectOption('medium')
    await expect(
      page.getByTestId('mixing-thinking-claude-code-description'),
    ).toContainText('Quicker than High')
    await expect
      .poll(async () => {
        const res = await request.get('/api/mixing/agents/thinking')
        return (await res.json()).data
      })
      .toEqual({ 'claude-code': 'medium', codex: 'high', canChange: true })

    expect((await start('claude-code')).thinking).toBe('medium')
    expect((await start('codex')).thinking).toBe('high')
    const list = await request.get('/api/mixing/terminals')
    expect(
      (await list.json()).data.terminals.find(
        ({ id }: { id: string }) => id === open.id,
      ).thinking,
    ).toBe('high')
  })

  test('a level the agent lacks, a shell, and a way round the route are refused', async ({
    request,
  }) => {
    const start = async (agent: string) => {
      const res = await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'terminal' },
      })
      return (await res.json()).data as { id: string; thinking: string | null }
    }
    const set = (id: string, level: unknown) =>
      request.post(`/api/mixing/terminals/${id}/thinking`, { data: { level } })
    const codex = await start('codex')
    for (const level of ['max', "high' -c x='1", 5, null]) {
      expect((await set(codex.id, level)).status(), String(level)).toBe(400)
    }
    const shell = await start('shell')
    expect(shell.thinking).toBeNull()
    expect((await set(shell.id, 'low')).status()).toBe(400)
    expect((await set('tnone', 'low')).status()).toBe(404)
    const setting = await request.put('/api/mixing/agents/thinking', {
      data: { codex: 'max' },
    })
    expect(setting.status()).toBe(400)
    const sideways = await request.post('/api/settings/app_settings', {
      data: { key: 'mixing_agent_thinking', value: '{"codex":"low"}' },
    })
    expect(sideways.status()).toBe(403)
  })
})
