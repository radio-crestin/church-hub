import { fileURLToPath } from 'node:url'
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * AI agents mix in Church Hub over MCP (CH-281): an MCP client (the SDK)
 * connects with the agent token, lists the tools, sets a fader on the
 * practice mixer, finds its change in the one change log with itself as the
 * author, and undoes it. The sidecar's `--mcp` stdio bridge answers
 * `initialize` with the know-how as instructions and the commands as prompts.
 */

interface Connection {
  url: string
  token: string
  stdio: { command: string; args: string[]; env: Record<string, string> }
}

interface Change {
  id: number
  source: string
  agent: string | null
  change: { target: { kind: string; number?: number }; param: string }
  before: number | null
  after: number | null
  undoOf: number | null
  undoneBy: number | null
}

const SERVER_ENTRY = fileURLToPath(
  new URL('../../server/src/index.ts', import.meta.url),
)

async function connection(request: APIRequestContext): Promise<Connection> {
  const res = await request.get('/api/mixing/agents/connection')
  expect(res.status()).toBe(200)
  return (await res.json()).data
}

async function level(request: APIRequestContext, channel: number) {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return (await res.json()).data.channels[channel - 1].level as number
}

async function latestChanges(request: APIRequestContext): Promise<Change[]> {
  const res = await request.get('/api/mixing/changes?limit=10')
  expect(res.status()).toBe(200)
  return (await res.json()).data.changes
}

/** The text of a tool's first content item, parsed as JSON. */
function json(result: Awaited<ReturnType<Client['callTool']>>): unknown {
  expect(result.isError ?? false).toBe(false)
  const [first] = result.content as { type: string; text: string }[]
  return JSON.parse(first?.text ?? 'null')
}

test.describe('Mixing: AI agents over MCP', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('an agent lists the tools, sets a fader as itself, and undoes it', async ({
    request,
  }) => {
    const { url, token } = await connection(request)
    const client = new Client({ name: 'e2e-agent', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Church-Hub-Agent': 'claude-code',
          },
        },
      }),
    )
    try {
      expect(client.getInstructions()).toContain('Church Hub')
      // The app's pages at the address a browser opens: this server's.
      expect(client.getInstructions()).toContain(
        `http://localhost:${new URL(url).port}/mixing?view=agents`,
      )
      const names = (await client.listTools()).tools.map((tool) => tool.name)
      for (const name of [
        'osc_set_parameter',
        'osc_undo_change',
        'list_playbooks',
        'agent_memory_get',
        'page_show',
        'map_highlight',
        'sound_note_add',
        'python_env',
        // The Changes area (CH-280): snapshots, backups, sessions, app data.
        'osc_take_snapshot',
        'osc_restore_snapshot',
        'osc_backup_restore',
        'osc_backup_files',
        'osc_diff_changes',
        'osc_list_sessions',
        'osc_list_markers',
        'data_backup_create',
        'app_data_backup_restore',
      ]) {
        expect(names).toContain(name)
      }

      const before = await level(request, 11)
      const target = before > -10 ? before - 4 : before + 4
      const set = await client.callTool({
        name: 'osc_set_parameter',
        arguments: {
          changes: [{ target: 'channel:11', param: 'level', value: target }],
          reason: 'E2E: a little less of channel 11',
        },
      })
      expect(set.isError ?? false).toBe(false)
      await expect.poll(() => level(request, 11)).toBeCloseTo(target, 0)

      const [logged] = await latestChanges(request)
      expect(logged).toMatchObject({
        source: 'ai',
        agent: 'Claude Code',
        change: { target: { kind: 'channel', number: 11 }, param: 'level' },
        undoneBy: null,
      })
      expect(logged?.before).toBeCloseTo(before, 0)

      const undo = json(
        await client.callTool({
          name: 'osc_undo_change',
          arguments: { changeId: logged?.id },
        }),
      ) as { undone: Change[]; refused: unknown[] }
      expect(undo.refused).toEqual([])
      expect(undo.undone[0]).toMatchObject({
        source: 'undo',
        undoOf: logged?.id,
        agent: 'Claude Code',
      })
      await expect.poll(() => level(request, 11)).toBeCloseTo(before, 0)
    } finally {
      await client.close()
    }
  })

  test("an agent can't apply its own Map mode proposal: only the person decides", async ({
    request,
  }) => {
    const { url, token } = await connection(request)
    const client = new Client({ name: 'e2e-agent', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    )
    try {
      const before = await level(request, 12)
      const proposal = json(
        await client.callTool({
          name: 'map_highlight',
          arguments: {
            reason: 'E2E: a proposal only the person may apply',
            changes: [
              { target: 'channel:12', param: 'level', value: before - 3 },
            ],
          },
        }),
      ) as { proposalId: string }

      const decided = await client.callTool({
        name: 'app_proposal_decide',
        arguments: { id: proposal.proposalId, decision: 'apply' },
      })
      expect(decided.isError).toBe(true)
      expect(JSON.stringify(decided.content)).toContain(
        'Only the person at Church Hub',
      )
      expect(await level(request, 12)).toBe(before)
      json(await client.callTool({ name: 'map_clear', arguments: {} }))
    } finally {
      await client.close()
    }
  })

  test('without the agent token an agent on this computer may only read', async ({
    request,
  }) => {
    const { url } = await connection(request)
    const client = new Client({ name: 'e2e-reader', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: 'Bearer cha_not-the-token' } },
      }),
    )
    try {
      const names = (await client.listTools()).tools.map((tool) => tool.name)
      expect(names).toContain('osc_get_state')
      expect(names).not.toContain('osc_set_parameter')
      expect(names).not.toContain('python_install')
    } finally {
      await client.close()
    }
  })

  test('the stdio flag answers initialize, with the know-how', async ({
    request,
  }) => {
    const { stdio } = await connection(request)
    const client = new Client({ name: 'codex', version: '1.0.0' })
    await client.connect(
      new StdioClientTransport({
        command: process.platform === 'win32' ? 'bun.exe' : 'bun',
        args: [SERVER_ENTRY, '--mcp'],
        env: { ...(process.env as Record<string, string>), ...stdio.env },
      }),
    )
    try {
      expect(client.getServerVersion()?.name).toBe('church-hub-mixing')
      expect(client.getInstructions()).toContain('Church Hub')
      const prompts = (await client.listPrompts()).prompts.map((p) => p.name)
      expect(prompts).toHaveLength(31)
      expect(prompts).toContain('mixing-eq')
      expect(prompts).toContain('virtual-mixer')
      const eq = await client.getPrompt({
        name: 'mixing-eq',
        arguments: { arguments: 'the lead vocal is harsh' },
      })
      const [message] = eq.messages
      expect(JSON.stringify(message?.content)).toContain(
        'the lead vocal is harsh',
      )
    } finally {
      await client.close()
    }
  })
})
