import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { waitForAgentWriteWindow } from './helpers/agent-write-window'
import { setAppLanguage } from './helpers/app-language'
import {
  fakeAgentCalls,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'
import {
  forgetPython,
  hidePython,
  readyMixcheckPython,
} from './helpers/mixcheck-python'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { writeProblemMix } from './helpers/problem-mix'

/**
 * The Mix review mode (CH-326): the person starts it from Proposals with what
 * to listen to; Claude Code or Codex runs the mix-review playbook and makes
 * the changes itself, each undone in Agent changes. With Approve each change,
 * its session has only Church Hub's MCP server and can't write to any mixer,
 * so it proposes instead. mix_check runs the Python mixcheck on a recording or a
 * capture, and its numbers are a proposal's evidence, naming its mixer.
 */

test.describe.configure({ mode: 'serial' })

interface Proposal {
  id: string
  sessionId: string | null
  reason: string
  evidence: string | null
  target: { kind: 'console' | 'virtual'; id: string; name: string | null }
  status: 'pending' | 'applied' | 'dismissed'
}

interface MixcheckTrack {
  name: string
  channel?: number
  role?: string
  findings?: string[]
  error?: string
}

interface Mixcheck {
  recording: string
  tracks: MixcheckTrack[]
  masking: { voice: string; masker: string; significant: boolean }[]
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function proposals(request: APIRequestContext) {
  return (await tool<{ proposals: Proposal[] }>(request, 'proposal_list'))
    .proposals
}

async function dismissPending(request: APIRequestContext) {
  for (const p of await proposals(request)) {
    if (p.status !== 'pending') continue
    await tool(request, 'app_proposal_decide', {
      id: p.id,
      decision: 'dismiss',
    })
  }
}

async function closeTerminals(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** A channel's pan as the console state has it (its own scale). */
async function pan(request: APIRequestContext, channel: number) {
  const res = await request.get('/api/mixing/state')
  return (await res.json()).data.channels[channel - 1].pan as number
}

/** The proposal a session saved, once it has. */
async function proposalOf(request: APIRequestContext, sessionId: string) {
  let saved: Proposal | undefined
  await expect
    .poll(
      async () => {
        saved = (await proposals(request)).find(
          (p) => p.sessionId === sessionId,
        )
        return saved
      },
      { timeout: 30_000 },
    )
    .toBeTruthy()
  return saved as Proposal
}

test.describe('Mixing: the Mix review mode', () => {
  let folder = ''
  const recordings: string[] = []

  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')
    folder = mkdtempSync(join(tmpdir(), 'church-hub-mix-review-'))
    writeProblemMix(folder, 'Worship')
  })

  test.beforeEach(async ({ page, request }) => {
    await closeTerminals(request)
    removeFakeAgents()
    await dismissPending(request)
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await closeTerminals(request)
    removeFakeAgents()
    await dismissPending(request)
    for (const recordingId of recordings) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
    await request.post('/api/mixing/disconnect')
    forgetPython()
    rmSync(folder, { recursive: true, force: true })
  })

  test('started from Proposals with a request, Claude Code runs the mix-review playbook and makes the change itself, undone in Agent changes', async ({
    page,
    request,
  }) => {
    installFakeAgent('claude')
    await waitForAgentWriteWindow(request)
    const before = await pan(request, 5)
    await page.goto('/mixing')
    await openAgentSection(page, 'proposals')

    const form = page.getByTestId('mixing-review-start')
    await expect(form).toBeVisible()
    await expect(
      form.getByRole('checkbox', { name: 'Approve each change' }),
    ).not.toBeChecked()
    await form
      .getByTestId('mixing-review-request')
      .fill('Listen to the worship team and make the vocals blend better')
    await form.getByTestId('mixing-review-run').click()

    await expect(page).toHaveURL(/view=agents/)
    // Its first message: the playbook, how to change the mix, the request.
    await expect(
      page.getByText(
        'What to review: Listen to the worship team and make the vocals blend better',
      ),
    ).toBeVisible()
    await expect(page.getByText(/playbook mix-review/).first()).toBeVisible()
    await expect(
      page.getByText(/Make the changes yourself/).first(),
    ).toBeVisible()
    await expect(page.getByText(/panned/).first()).toBeVisible()
    // A full session: no tag, its own MCP config, nothing proposed.
    await expect(
      page.locator('[data-testid^="mixing-terminal-review-"]'),
    ).toHaveCount(0)
    expect(fakeAgentCalls('claude').at(-1)).not.toContain('--strict-mcp-config')
    await expect.poll(() => pan(request, 5)).not.toBe(before)
    expect(
      (await proposals(request)).filter((p) => p.status === 'pending'),
    ).toHaveLength(0)

    // Undo in Agent changes puts it back.
    await openAgentSection(page, 'changes')
    const changes = page.getByTestId('mixing-agent-changes')
    // Opened, the line says what for.
    await changes.locator('[data-testid$="-select"]').first().click()
    await expect(
      changes.getByText('Pan channel 5 a little to the left').first(),
    ).toBeVisible()
    await changes.locator('[data-testid$="-undo"]').first().click()
    await expect.poll(() => pan(request, 5)).toBe(before)
  })

  test('with Approve each change, Claude Code gets only Church Hub and proposes instead of writing', async ({
    page,
    request,
  }) => {
    installFakeAgent('claude')
    await waitForAgentWriteWindow(request)
    await page.goto('/mixing')
    await openAgentSection(page, 'proposals')

    const form = page.getByTestId('mixing-review-start')
    const approve = form.getByRole('checkbox', { name: 'Approve each change' })
    await approve.check()
    await expect(form).toContainText('Nothing changes until you apply it.')
    await form
      .getByTestId('mixing-review-request')
      .fill('Listen to the worship team and propose a better vocal blend')
    await form.getByTestId('mixing-review-run').click()

    await expect(page).toHaveURL(/view=agents/)
    const tag = page.locator('[data-testid^="mixing-terminal-review-"]')
    await expect(tag).toHaveText('Proposes only')
    const sessionId = (await tag.getAttribute('data-testid'))?.replace(
      'mixing-terminal-review-',
      '',
    ) as string
    await expect(
      page.getByText(/I approve each change: propose them/).first(),
    ).toBeVisible()
    expect(fakeAgentCalls('claude').at(-1)).toContain('--strict-mcp-config')

    const saved = await proposalOf(request, sessionId)
    expect(saved.evidence).toContain('mixing_channels answered 403')
    expect(saved.target.kind).toBe('console')
    await openAgentSection(page, 'proposals')
    await expect(
      page
        .getByTestId('mixing-proposals-pending')
        .getByText('Pan channel 5 a little to the left'),
    ).toBeVisible()
    // This device keeps the choice for the next review.
    await page.reload()
    await openAgentSection(page, 'proposals')
    await expect(
      page
        .getByTestId('mixing-review-start')
        .getByRole('checkbox', { name: 'Approve each change' }),
    ).toBeChecked()
  })

  test("Codex approving each change gets the same: only Church Hub's MCP server, its write refused, a proposal instead", async ({
    request,
  }) => {
    installFakeAgent('codex')
    await waitForAgentWriteWindow(request)
    const started = await request.post('/api/mixing/terminals', {
      data: {
        agent: 'codex',
        mode: 'conversation',
        mixReview: true,
        review: true,
        prompt: 'the preacher sounds boomy',
      },
    })
    expect(started.status(), await started.text()).toBe(201)
    const terminal = (await started.json()).data as {
      id: string
      review: boolean
    }
    expect(terminal.review).toBe(true)
    // The whole mcp_servers table: the person's own servers are not loaded.
    // The program writes its call when it starts: soon after the 201.
    await expect
      .poll(() => fakeAgentCalls('codex').at(-1) ?? '')
      .toContain('mcp_servers={ church-hub = {')
    expect(fakeAgentCalls('codex').at(-1)).not.toContain(
      'mcp_servers.church-hub.url',
    )

    const saved = await proposalOf(request, terminal.id)
    expect(saved.evidence).toBe('mixing_channels answered 403; strict: true')

    // A review starts as a conversation, never a raw terminal or a shell.
    for (const data of [
      { agent: 'codex', mode: 'terminal', mixReview: true },
      { agent: 'codex', mode: 'terminal', review: true },
      { agent: 'shell', mode: 'terminal', review: true },
      { agent: 'shell', mode: 'terminal', mixReview: true },
    ]) {
      const refused = await request.post('/api/mixing/terminals', { data })
      expect(refused.status()).toBe(400)
    }
  })

  test("mix_check runs mixcheck on a recording and a capture, and its numbers are a proposal's evidence for its mixer", async ({
    request,
  }) => {
    test.setTimeout(300_000)
    const restore = hidePython()
    const missing = await request.post('/api/mixing/tools/mix_check', {
      data: {},
    })
    expect(missing.status()).toBe(409)
    expect(await missing.text()).toContain('python_env')
    restore()
    test.skip(!readyMixcheckPython(), 'needs uv to set up Python for mixcheck')

    const imported = await tool<{ recording: { id: string } }>(
      request,
      'recording_import',
      { path: folder, name: 'Worship team' },
    )
    const recordingId = imported.recording.id
    recordings.push(recordingId)
    await expect
      .poll(
        async () =>
          (
            await tool<{ recordings: { id: string; status: string }[] }>(
              request,
              'recording_list',
            )
          ).recordings.find((r) => r.id === recordingId)?.status,
        { timeout: 30_000 },
      )
      .toBe('done')

    const checked = await tool<Mixcheck>(request, 'mix_check', {
      recordingId,
      seconds: 10,
    })
    expect(checked.recording).toBe(recordingId)
    expect(checked.tracks.map((t) => t.name)).toEqual([
      'Vocal',
      'Vocal post',
      'Vocal mic 2',
      'Keys',
    ])
    expect(checked.tracks.find((t) => t.name === 'Vocal')?.role).toBe('vocal')
    expect(checked.tracks.find((t) => t.name === 'Keys')?.role).toBe(
      'instrument',
    )
    const masked = checked.masking.find((m) => m.masker === 'Keys')
    expect(masked?.significant).toBe(true)

    // The practice mixer's USB sends, as routed now.
    const capture = await tool<{ id: string }>(request, 'audio_capture', {
      channels: [1, 2],
      seconds: 3,
    })
    const fromCapture = await tool<Mixcheck>(request, 'mix_check', {
      captureId: capture.id,
      masking: false,
    })
    expect(fromCapture.tracks.map((t) => t.channel)).toEqual([1, 2])
    expect(fromCapture.tracks.every((t) => !t.error)).toBe(true)

    const mixers = await tool<
      { kind: 'console' | 'virtual'; id: string; active: boolean }[]
    >(request, 'list_mixers')
    const consoleMixer = mixers.find((m) => m.kind === 'console' && m.active)
    expect(consoleMixer).toBeTruthy()
    const vocal = checked.tracks.find((t) => t.name === 'Vocal')
    const proposal = await tool<Proposal>(request, 'proposal_save', {
      reason: 'Dip the keys where the vocal is understood',
      evidence: `mixcheck: ${masked ? `${masked.voice} masked by ${masked.masker}` : ''}; ${vocal?.findings?.[0] ?? ''}`,
      changes: [{ target: 'channel:4', param: 'level', value: -3 }],
      mixer: { kind: 'console', id: consoleMixer?.id },
    })
    expect(proposal.evidence).toContain('masked by Keys')
    expect(proposal.target).toMatchObject({
      kind: 'console',
      id: consoleMixer?.id,
    })
  })

  test('the mix-review playbook ships, and mix_check is in the API docs', async ({
    request,
  }) => {
    const playbook = await tool<{ id: string; steps: unknown[] }>(
      request,
      'get_playbook',
      { id: 'mix-review' },
    )
    expect(playbook.id).toBe('mix-review')
    expect(playbook.steps).toHaveLength(6)
    const spec = await (await request.get('/api/openapi.json')).json()
    expect(spec.paths['/api/mixing/tools/mix_check']?.post).toBeTruthy()
  })
})
