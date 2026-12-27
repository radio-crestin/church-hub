import { readFileSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  fakeAgentCalls,
  fakeCodexThreads,
  installFakeAgent,
  removeFakeAgents,
  writeFakeAgentConfig,
} from './helpers/fake-agents'

/**
 * Claude Code and Codex in Mixing › Agents (CH-282) start in the permission
 * mode Settings › Mixing › AI agents sets (CH-270): in a terminal its flags
 * come right after the program's name; headless as a conversation, Claude
 * Code gets the same flags and its prompts on stdio, and Codex's app
 * server gets the mode with its thread. A restart takes the mode as it is
 * then. The stand-ins (helpers/fake-agents.ts) record their arguments; the
 * real programs never run.
 */

const DEFAULT_MODES = { claudeCode: 'ask', codex: 'ask' }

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
    await setModes(request, { claudeCode: 'off', codex: 'free' })
    const start = async (agent: string) => {
      const res = await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'terminal' },
      })
      expect(res.status(), await res.text()).toBe(201)
      return (await res.json()).data.id as string
    }
    const claude = await start('claude-code')
    expect(await lastCall('claude', 1)).toMatch(
      /^--permission-mode default --disallowedTools Bash,PowerShell,Monitor,mcp__church-hub__python_install --mcp-config /,
    )
    const codex = await start('codex')
    expect(await lastCall('codex', 1)).toMatch(
      /^-c approval_policy='never' -c sandbox_mode='danger-full-access' -c /,
    )

    await setModes(request, { claudeCode: 'free', codex: 'ask' })
    const restart = async (id: string) => {
      const res = await request.post(`/api/mixing/terminals/${id}/restart`)
      expect(res.status(), await res.text()).toBe(200)
    }
    await restart(claude)
    expect(await lastCall('claude', 2)).toMatch(
      /^--dangerously-skip-permissions --mcp-config /,
    )
    await restart(codex)
    // Codex asks before every command by itself in a folder it doesn't trust.
    const asks = await lastCall('codex', 2)
    expect(asks).toMatch(/^-c sandbox_mode='danger-full-access' -c /)
    expect(asks).toContain("trust_level = 'untrusted'")
    expect(asks).toContain("python_install = { approval_mode = 'prompt' }")
    // The mode is the administrator's call: a terminal can't choose its own.
    const asked = await request.post('/api/mixing/terminals', {
      data: { agent: 'claude-code', mode: 'terminal', permissions: 'full' },
    })
    expect(asked.status(), await asked.text()).toBe(201)
    expect(await lastCall('claude', 3)).toMatch(
      /^--dangerously-skip-permissions --mcp-config /,
    )
  })

  test('asking first: Claude Code gets the list of what asks, and a Codex whose own config says when to ask runs no commands in its terminal', async ({
    request,
  }) => {
    await closeAll(request)
    await setModes(request, DEFAULT_MODES)
    const start = async (agent: string) => {
      const res = await request.post('/api/mixing/terminals', {
        data: { agent, mode: 'terminal' },
      })
      expect(res.status(), await res.text()).toBe(201)
    }
    const claudeCalls = fakeAgentCalls('claude').length
    await start('claude-code')
    const settings =
      /^--permission-mode default --settings (.+?church-hub\.ask\.json) --mcp-config /.exec(
        await lastCall('claude', claudeCalls + 1),
      )?.[1]
    expect(JSON.parse(readFileSync(settings as string, 'utf8'))).toEqual({
      permissions: { ask: ['mcp__church-hub__python_install'] },
    })

    writeFakeAgentConfig('codex', "approval_policy = 'never'\n")
    const codexCalls = fakeAgentCalls('codex').length
    await start('codex')
    const codex = await lastCall('codex', codexCalls + 1)
    expect(codex).toMatch(
      /^-c approval_policy='never' -c sandbox_mode='read-only' -c features\.shell_tool=false -c /,
    )
    expect(codex).toContain("disabled_tools=['python_install']")

    await setModes(request, { claudeCode: 'ask', codex: 'off' })
    await start('codex')
    expect(await lastCall('codex', codexCalls + 2)).toContain(
      "disabled_tools=['python_install']",
    )
  })

  test('headless, Claude Code keeps its mode and asks on stdio, and Codex gets its mode with the thread', async ({
    request,
  }) => {
    await closeAll(request)
    await setModes(request, { claudeCode: 'off', codex: 'free' })
    const claudeCalls = fakeAgentCalls('claude').length
    const started = await request.post('/api/mixing/terminals', {
      data: { agent: 'claude-code', mode: 'conversation' },
    })
    expect(started.status(), await started.text()).toBe(201)
    expect((await started.json()).data.mode).toBe('conversation')
    expect(await lastCall('claude', claudeCalls + 1)).toMatch(
      /^--permission-mode default --disallowedTools Bash,PowerShell,Monitor,mcp__church-hub__python_install --mcp-config .* --session-id [0-9a-f-]{36} --output-format stream-json --verbose --input-format stream-json --permission-prompt-tool stdio$/,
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
})
