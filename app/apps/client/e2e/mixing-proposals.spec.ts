import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { waitForAgentWriteWindow } from './helpers/agent-write-window'
import { setAppLanguage } from './helpers/app-language'
import { changeRowsSince, lastChangeId } from './helpers/change-rows'
import {
  fakeAgentCalls,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixingTab } from './helpers/mixing-tabs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { signedInUser } from './helpers/signed-in-user'

/**
 * Saved proposals and the proposals-only gate (CH-325): a proposals-only session
 * connects with its own token, so Church Hub knows it is calling; its
 * writes to a mixer are refused and it proposes instead. Each proposal
 * names its mixer (CH-324), shows that as a grey tag, and a person applies
 * (a console backup first, then one undoable change group), dismisses, or
 * applies them all; a Host FX proposal is the virtual mixer's, applied
 * through its change log (CH-295). The fake Claude Code (helpers/fake-claude-stream.mjs)
 * plays the agent; the real one never runs. A change to the console's
 * setup (routing, +48V) needs `mixing.setup` from the person applying it.
 */

interface Proposal {
  id: string
  agent: string | null
  sessionId: string | null
  reason: string
  evidence: string | null
  target: { kind: 'console' | 'virtual'; id: string; name: string | null }
  status: 'pending' | 'applied' | 'dismissed'
  groupId: string | null
  snapshotId: number | null
  skipped: number
}

interface LoggedChange {
  id: number
  groupId: string
  source: string
  agent: string | null
  change: { param: string }
  after: unknown
  mixer: { kind: string; id: string } | null
}

/** A request context that calls the tools as an agent on this computer would (the shared agent token). */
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

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as T
}

async function proposals(request: APIRequestContext) {
  return (await tool<{ proposals: Proposal[] }>(request, 'proposal_list', {}))
    .proposals
}

async function level(request: APIRequestContext, channel: number) {
  const res = await request.get('/api/mixing/state')
  return (await res.json()).data.channels[channel - 1].level as number
}

async function loggedChanges(request: APIRequestContext) {
  const res = await request.get('/api/mixing/changes?limit=50')
  return (await res.json()).data.changes as LoggedChange[]
}

/** Dismisses what earlier tests left pending, so each starts with none. */
async function dismissPending(request: APIRequestContext) {
  for (const p of await proposals(request)) {
    if (p.status !== 'pending') continue
    await tool(request, 'app_proposal_decide', {
      id: p.id,
      decision: 'dismiss',
    })
  }
}

const HOST_FX_SLOT = 'proposal-chain'

/** The plate's decay in the proposals' Host FX slot. */
async function plateDecay(request: APIRequestContext) {
  const { slots } = await tool<{
    slots: {
      slotId: string
      chain: { id: string; params: Record<string, number> }[]
    }[]
  }>(request, 'host_fx_slots', {})
  const slot = slots.find((s) => s.slotId === HOST_FX_SLOT)
  return slot?.chain.find((e) => e.id === 'plate')?.params.decay
}

async function removeHostFxRouting(request: APIRequestContext) {
  const { slots } = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const slot of slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

async function closeTerminals(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

test.describe('Mixing: saved proposals and the proposals-only gate', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
  })

  test.beforeEach(async ({ page, request }) => {
    await dismissPending(request)
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await closeTerminals(request)
    removeFakeAgents()
    await dismissPending(request)
    await request.post('/api/mixing/disconnect')
  })

  test("a proposals-only session's write is refused, and it proposes instead", async ({
    request,
  }) => {
    await closeTerminals(request)
    removeFakeAgents()
    installFakeAgent('claude')
    await waitForAgentWriteWindow(request)
    const [newest] = await loggedChanges(request)
    const since = newest?.id ?? 0

    const started = await request.post('/api/mixing/terminals', {
      data: {
        agent: 'claude-code',
        mode: 'conversation',
        review: true,
        prompt: 'review the vocals',
      },
    })
    expect(started.status(), await started.text()).toBe(201)
    const terminal = (await started.json()).data as {
      id: string
      review: boolean
    }
    expect(terminal.review).toBe(true)
    // Only the session's own MCP server: never one registered with the shared token.
    // The program writes its call when it starts: soon after the 201.
    await expect
      .poll(() => fakeAgentCalls('claude').at(-1) ?? '')
      .toContain('--strict-mcp-config')

    // The agent hears back a refusal (403), its tool list has no mixer
    // writes, and the proposal it saves instead is its session's.
    let saved: Proposal | undefined
    await expect
      .poll(
        async () => {
          saved = (await proposals(request)).find(
            (p) => p.sessionId === terminal.id,
          )
          return saved
        },
        { timeout: 30_000 },
      )
      .toBeTruthy()
    expect(saved).toMatchObject({
      agent: 'Claude Code',
      reason: 'Pan channel 5 a little to the left',
      evidence: 'mixing_channels answered 403; listed: false',
      status: 'pending',
      target: { kind: 'console' },
    })
    // Nothing reached the console from it.
    const fromAgent = (await loggedChanges(request)).filter(
      (c) => c.id > since && c.agent === 'Claude Code',
    )
    expect(fromAgent).toEqual([])
    await closeTerminals(request)
  })

  test('a proposal shows its mixer; Apply writes it as one undoable change, Dismiss writes nothing', async ({
    page,
    request,
  }) => {
    await tool(request, 'osc_set_parameter', {
      changes: [{ target: 'channel:13', param: 'level', value: -10 }],
    })
    const agent = await asAgent(request)
    try {
      const forConsole = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Bring the lead vocal up 4 dB',
        evidence: 'Vocal −24 LUFS, 6 dB under the band',
        changes: [{ target: 'channel:13', param: 'level', value: -6 }],
      })
      const toDismiss = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Pull the lead vocal down 3 dB',
        changes: [{ target: 'channel:13', param: 'level', value: -13 }],
      })
      expect(forConsole.target.kind).toBe('console')
      // The virtual mixer takes only its own (Host FX) values.
      const mixed = await agent.post('/api/mixing/tools/proposal_save', {
        data: {
          reason: 'A console value for the virtual mixer',
          changes: [{ target: 'channel:13', param: 'level', value: -6 }],
          mixer: { kind: 'virtual', id: 'virtual' },
        },
      })
      expect(mixed.status()).toBe(400)
      // Saved, not written.
      expect(await level(request, 13)).toBe(-10)

      await page.goto('/mixing?view=mixer')
      await openAgentSection(page, 'proposals')
      const cards = page.getByTestId('mixing-proposals-pending')
      const consoleCard = cards.locator(`[data-proposal-id="${forConsole.id}"]`)
      const dismissCard = cards.locator(`[data-proposal-id="${toDismiss.id}"]`)
      await expect(consoleCard.getByTestId('mixer-tag')).toHaveText('Console')
      await expect(
        consoleCard.getByTestId('mixing-proposal-evidence'),
      ).toHaveText('Vocal −24 LUFS, 6 dB under the band')
      // Apply: a backup first, then the agent's change approved by the person, tagged Console.
      await consoleCard.getByTestId('mixing-proposal-apply').click()
      await expect.poll(() => level(request, 13)).toBe(-6)
      const applied = (await proposals(request)).find(
        (p) => p.id === forConsole.id,
      ) as Proposal
      expect(applied.status).toBe('applied')
      expect(applied.snapshotId).not.toBeNull()
      const decided = page.getByTestId('mixing-proposals-decided')
      await expect(
        decided.locator(`[data-proposal-id="${forConsole.id}"]`),
      ).toHaveAttribute('data-status', 'applied')
      const written = (await loggedChanges(request)).find(
        (c) => c.groupId === applied.groupId,
      ) as LoggedChange
      expect(written).toMatchObject({
        source: 'ai',
        agent: 'Claude Code',
        after: -6,
        mixer: { kind: 'console', id: applied.target.id },
      })

      // Undo in the agent's changes puts it back.
      await openAgentSection(page, 'changes')
      await page
        .getByTestId('mixing-agent-changes')
        .getByTestId(`mixing-change-${written.id}-undo`)
        .click()
      await expect.poll(() => level(request, 13)).toBe(-10)

      // Dismiss writes nothing.
      await openAgentSection(page, 'proposals')
      await dismissCard.getByTestId('mixing-proposal-dismiss').click()
      await expect(
        decided.locator(`[data-proposal-id="${toDismiss.id}"]`),
      ).toHaveAttribute('data-status', 'dismissed')
      expect(await level(request, 13)).toBe(-10)
    } finally {
      await agent.dispose()
    }
  })

  test("a Host FX proposal is the virtual mixer's: Apply writes it through the change log, with no console backup, and Undo in Changes puts it back", async ({
    page,
    request,
  }) => {
    await removeHostFxRouting(request)
    const before = await lastChangeId(request)
    await tool(request, 'host_fx_routing_apply', {
      kind: 'insert',
      channel: 2,
      name: 'Proposal Chain',
    })
    await tool(request, 'host_fx_add', {
      slotId: HOST_FX_SLOT,
      effect: 'plate',
      preset: 'Lead vocal',
    })
    expect(await plateDecay(request)).toBe(1.8)
    const agent = await asAgent(request)
    try {
      // Host FX values go to the virtual mixer without naming it, in a proposal of their own.
      const forVirtual = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'A shorter plate on the vocal',
        changes: [
          {
            target: `hostfx:${HOST_FX_SLOT}:plate`,
            param: 'decay',
            value: 1.2,
          },
        ],
      })
      expect(forVirtual.target).toEqual({
        kind: 'virtual',
        id: 'virtual',
        name: 'Virtual mixer',
      })
      const mixed = await agent.post('/api/mixing/tools/proposal_save', {
        data: {
          reason: 'Host FX and a fader together',
          changes: [
            {
              target: `hostfx:${HOST_FX_SLOT}:plate`,
              param: 'decay',
              value: 1.2,
            },
            { target: 'channel:13', param: 'level', value: -6 },
          ],
        },
      })
      expect(mixed.status()).toBe(400)
      const outOfRange = await agent.post('/api/mixing/tools/proposal_save', {
        data: {
          reason: 'Too long a plate',
          changes: [
            {
              target: `hostfx:${HOST_FX_SLOT}:plate`,
              param: 'decay',
              value: 30,
            },
          ],
        },
      })
      expect(outOfRange.status()).toBe(400)
      // Saved, not written.
      expect(await plateDecay(request)).toBe(1.8)

      await page.goto('/mixing?view=mixer')
      await openAgentSection(page, 'proposals')
      const card = page
        .getByTestId('mixing-proposals-pending')
        .locator(`[data-proposal-id="${forVirtual.id}"]`)
      await expect(card.getByTestId('mixer-tag')).toHaveText('Virtual mixer')
      await expect(card.getByTestId('mixing-proposal-values')).toContainText(
        'Proposal Chain · Vocal Plate · Decay → 1.2',
      )
      await expect(card.getByTestId('mixing-proposal-blocked')).toHaveCount(0)
      await expect(card.getByTestId('mixing-proposal-apply')).toHaveText(
        'Apply in the virtual mixer',
      )

      await card.getByTestId('mixing-proposal-apply').click()
      await expect.poll(() => plateDecay(request)).toBe(1.2)
      const applied = (await proposals(request)).find(
        (p) => p.id === forVirtual.id,
      ) as Proposal
      expect(applied.status).toBe('applied')
      // A console backup doesn't hold Host FX: none is taken; Changes undoes it.
      expect(applied.snapshotId).toBeNull()
      const written = (await loggedChanges(request)).find(
        (c) => c.groupId === applied.groupId,
      ) as LoggedChange
      expect(written).toMatchObject({
        source: 'ai',
        agent: 'Claude Code',
        change: { param: 'param/decay' },
        after: 1.2,
        mixer: { kind: 'virtual', id: 'virtual' },
      })

      await openAgentSection(page, 'changes')
      await page
        .getByTestId('mixing-agent-changes')
        .getByTestId(`mixing-change-${written.id}-undo`)
        .click()
      await expect.poll(() => plateDecay(request)).toBe(1.8)

      // The insert's routing on the console, named as In/Out names it, never by its address.
      await page.goto('/mixing')
      await setMixingPane(page, 'changes', true)
      const changes = page.getByTestId('mixing-pane-changes')
      await expect(changes).toContainText('Inputs 1-8 source')
      const own = await changeRowsSince(changes, before)
      expect(own.some((row) => row.includes('Inputs 1-8 source'))).toBe(true)
      expect(own.filter((row) => row.includes('/config/routing/'))).toEqual([])
    } finally {
      await agent.dispose()
      await removeHostFxRouting(request)
    }
  })

  test('Apply all applies every pending proposal for the connected console, each its own change group', async ({
    page,
    request,
  }) => {
    await tool(request, 'osc_set_parameter', {
      changes: [
        { target: 'channel:14', param: 'level', value: -12 },
        { target: 'channel:15', param: 'level', value: -12 },
      ],
    })
    const agent = await asAgent(request)
    try {
      const first = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Choir left up 2 dB',
        changes: [{ target: 'channel:14', param: 'level', value: -10 }],
      })
      const second = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Choir right up 3 dB',
        changes: [{ target: 'channel:15', param: 'level', value: -9 }],
      })
      await page.goto('/mixing?view=mixer')
      await openAgentSection(page, 'proposals')
      await page.getByTestId('mixing-proposals-apply-all').click()
      await expect.poll(() => level(request, 14)).toBe(-10)
      await expect.poll(() => level(request, 15)).toBe(-9)
      await expect(page.getByTestId('mixing-proposals-pending')).toHaveCount(0)

      const after = await proposals(request)
      const a = after.find((p) => p.id === first.id) as Proposal
      const b = after.find((p) => p.id === second.id) as Proposal
      expect([a.status, b.status]).toEqual(['applied', 'applied'])
      // A person's Apply all isn't held to the agent's pace: nothing skipped.
      expect([a.skipped, b.skipped]).toEqual([0, 0])
      // One backup before them all; each undone on its own.
      expect(a.snapshotId).toBe(b.snapshotId)
      expect(a.groupId).not.toBe(b.groupId)
    } finally {
      await agent.dispose()
    }
  })

  test("a change to the console's setup needs mixing.setup from the person applying it", async ({
    request,
    baseURL,
  }) => {
    const agent = await asAgent(request)
    const token = await signedInUser(request, baseURL as string, [
      'mixing.view',
      'mixing.control',
    ])
    const operator = await playwrightRequest.newContext({
      baseURL,
      extraHTTPHeaders: { Cookie: `user_auth=${token}` },
    })
    try {
      const phantom = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Phantom power on the choir condenser',
        changes: [{ target: 'headamp:6', param: 'phantom', value: true }],
      })
      const refused = await operator.post(
        '/api/mixing/tools/app_proposal_decide',
        { data: { id: phantom.id, decision: 'apply' } },
      )
      expect(refused.status()).toBe(403)
      expect((await refused.json()).error).toContain('mixing.setup')
      // Apply all leaves it pending, with why.
      const all = await tool<{ left: { id: string; reason: string }[] }>(
        operator,
        'app_proposals_apply_all',
        {},
      )
      expect(all.left.find((l) => l.id === phantom.id)?.reason).toContain(
        'mixing.setup',
      )
      const after = (await proposals(request)).find(
        (p) => p.id === phantom.id,
      ) as Proposal
      expect(after.status).toBe('pending')
    } finally {
      await operator.dispose()
      await agent.dispose()
    }
  })

  test('only a person decides, and a proposal names a mixer that exists', async ({
    request,
  }) => {
    const agent = await asAgent(request)
    try {
      const saved = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Mute the spare mic',
        changes: [{ target: 'channel:16', param: 'on', value: false }],
      })
      const byAgent = await agent.post(
        '/api/mixing/tools/app_proposal_decide',
        {
          data: { id: saved.id, decision: 'apply' },
        },
      )
      expect(byAgent.status()).toBe(403)
      expect((await byAgent.json()).error).toContain(
        'Only the person at Church Hub',
      )
      const unknown = await agent.post('/api/mixing/tools/proposal_save', {
        data: {
          reason: 'For a console that was never saved',
          changes: [{ target: 'channel:1', param: 'level', value: -6 }],
          mixer: { kind: 'console', id: 'no-such-console' },
        },
      })
      expect(unknown.status()).toBe(400)
    } finally {
      await agent.dispose()
    }
  })

  for (const screen of [
    { on: 'a phone', width: 390, height: 844 },
    {
      on: 'a laptop where Agents was left on Changes',
      width: 1280,
      height: 720,
    },
  ])
    test(`beside the faders, See shows the change that waits for an OK: on ${screen.on}`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize(screen)
      // Who has an agent also has Mix review's form where the changes wait.
      installFakeAgent('claude')
      const agent = await asAgent(request)
      const waiting = await tool<Proposal>(agent, 'proposal_save', {
        reason: 'Lower the guitar, it covers the voice',
        changes: [{ target: 'channel:9', param: 'level', value: -12 }],
      })
      try {
        await page.goto('/mixing?view=agents')
        if (screen.width > 1024)
          await page.getByTestId('mixing-agent-all-changes').click()
        await openMixingTab(page, 'mixer')
        await page.getByTestId('mixing-bar-pane-agent').click()
        await page.getByTestId('mixing-agent-see-proposals').click()
        await expect(
          page.locator(`[data-proposal-id="${waiting.id}"]`),
        ).toBeInViewport()
      } finally {
        await tool(request, 'app_proposal_decide', {
          id: waiting.id,
          decision: 'dismiss',
        })
        await agent.dispose()
      }
    })
})
