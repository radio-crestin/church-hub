import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  fakeAgentCalls,
  fakeCodexThreads,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'

/**
 * Claude Code and Codex in Mixing › Agents (CH-282) start in the permission
 * mode Settings › Mixing › AI agents sets (CH-270): in a terminal its flags
 * come right after the program's name; headless as a conversation, Claude
 * Code gets the same flags and its prompts on stdio, and Codex's app
 * server gets the mode with its thread. A restart takes the mode as it is
 * then, and the New session card says which mode applies. The stand-ins
 * (helpers/fake-agents.ts) record their arguments; the real programs never
 * run.
 */

const DEFAULT_MODES = { claudeCode: 'accept-edits', codex: 'ask' }

async function setModes(
  request: APIRequestContext,
  modes: { claudeCode: string; codex: string },
) {
  const res = await request.put('/api/mixing/agents/permissions', {
    data: modes,
  })
  expect(res.status(), await res.text()).toBe(200)
}

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** The arguments the stand-in for `program` was last started with. */
async function lastCall(program: 'claude' | 'codex', calls: number) {
  await expect.poll(() => fakeAgentCalls(program).length).toBe(calls)
  return fakeAgentCalls(program).at(-1) as string
}

test.describe('Terminals: the agents start in their permission modes', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(() => {
    removeFakeAgents()
    installFakeAgent('claude')
    installFakeAgent('codex')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    await setModes(request, DEFAULT_MODES)
    removeFakeAgents()
  })

  test("a terminal runs each agent with its mode's flags first, and a restart takes the mode as it is then", async ({
    request,
  }) => {
    await setModes(request, { claudeCode: 'plan', codex: 'full-access' })
    const start = async (agent: string) => {
      const res = await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'terminal' },
      })
      expect(res.status(), await res.text()).toBe(201)
      return (await res.json()).data.id as string
    }
    const claude = await start('claude-code')
    expect(await lastCall('claude', 1)).toMatch(
      /^--permission-mode plan --mcp-config /,
    )
    const codex = await start('codex')
    expect(await lastCall('codex', 1)).toMatch(
      /^--ask-for-approval never --sandbox danger-full-access -c /,
    )

    await setModes(request, { claudeCode: 'bypass', codex: 'ask' })
    const restart = async (id: string) => {
      const res = await request.post(`/api/mixing/terminals/${id}/restart`)
      expect(res.status(), await res.text()).toBe(200)
    }
    await restart(claude)
    expect(await lastCall('claude', 2)).toMatch(
      /^--dangerously-skip-permissions --mcp-config /,
    )
    await restart(codex)
    expect(await lastCall('codex', 2)).toMatch(
      /^--ask-for-approval on-request --sandbox workspace-write -c /,
    )
    // The mode is the administrator's call: a terminal can't choose its own.
    const asked = await request.post('/api/mixing/terminals', {
      data: { agent: 'claude-code', mode: 'terminal', permissions: 'full' },
    })
    expect(asked.status(), await asked.text()).toBe(201)
    expect(await lastCall('claude', 3)).toMatch(
      /^--dangerously-skip-permissions --mcp-config /,
    )
  })

  test('headless, Claude Code keeps its mode and asks on stdio, and Codex gets its mode with the thread', async ({
    request,
  }) => {
    await closeAll(request)
    await setModes(request, { claudeCode: 'plan', codex: 'full-access' })
    const claudeCalls = fakeAgentCalls('claude').length
    const started = await request.post('/api/mixing/terminals', {
      data: { agent: 'claude-code', mode: 'conversation' },
    })
    expect(started.status(), await started.text()).toBe(201)
    expect((await started.json()).data.mode).toBe('conversation')
    expect(await lastCall('claude', claudeCalls + 1)).toMatch(
      /^--permission-mode plan --mcp-config .* --session-id [0-9a-f-]{36} --output-format stream-json --verbose --input-format stream-json --permission-prompt-tool stdio$/,
    )

    const codexCalls = fakeAgentCalls('codex').length
    const codex = await request.post('/api/mixing/terminals', {
      data: { agent: 'codex', mode: 'conversation' },
    })
    expect(codex.status(), await codex.text()).toBe(201)
    expect(await lastCall('codex', codexCalls + 1)).toMatch(/ app-server$/)
    await expect
      .poll(() => fakeCodexThreads().at(-1))
      .toMatchObject({
        approvalPolicy: 'never',
        sandbox: 'danger-full-access',
      })
  })

  test('the New session card says which mode the agent starts in, and where it is changed', async ({
    page,
    request,
  }) => {
    await closeAll(request)
    await setModes(request, { claudeCode: 'plan', codex: 'ask' })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=agents')
    await expect(page.getByTestId('mixing-terminal-new-card')).toBeVisible()
    await page.getByTestId('mixing-terminal-agent-claude-code').click()
    await expect(page.getByTestId('mixing-terminal-mode-label')).toHaveText(
      'Plan',
    )
    await page.getByTestId('mixing-terminal-agent-codex').click()
    await expect(page.getByTestId('mixing-terminal-mode-label')).toHaveText(
      'Ask for approval',
    )
    await page.getByTestId('mixing-terminal-agent-shell').click()
    await expect(page.getByTestId('mixing-terminal-mode')).toHaveCount(0)
    await page.getByTestId('mixing-terminal-agent-codex').click()
    await page.getByTestId('mixing-terminal-mode-open').click()
    await expect(page).toHaveURL(/\/settings\/mixing\/agents/)
  })
})
