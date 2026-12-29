import { existsSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  fakeCodexOverrides,
  fakeCodexSteers,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'
import { createUser, loginToken } from './helpers/mixing-user'
import {
  type MockHearingProvider,
  startMockHearingProvider,
} from './helpers/mock-hearing-provider'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Hearing for the mixing agents (CH-327): audio_hear sends a capture's clip
 * to an audio model only while an administrator allows audio to leave this
 * computer (Settings › Mixing › Listening and analysis). Claude Code gets the model's answer
 * (here a stand-in OpenRouter); Codex runs on GPT-6.3 Astra and hears the clip
 * itself, steered into its running turn. Either way the chat says what left
 * and where, and what was heard becomes a proposal's evidence for its mixer.
 */

test.describe.configure({ mode: 'serial' })

const HEARD = 'Muddy around 300 Hz, a little boxy; no feedback.'
const OPENROUTER_KEY = 'sk-or-e2e-hearing-key'

interface Proposal {
  sessionId: string | null
  evidence: string | null
  status: string
  target: { kind: 'console' | 'virtual'; id: string }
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

async function closeTerminals(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** A conversation started with its first message; its id. */
async function startChat(
  request: APIRequestContext,
  agent: 'claude-code' | 'codex',
  prompt: string,
): Promise<string> {
  const started = await request.post('/api/mixing/terminals', {
    data: { agent, mode: 'conversation', prompt },
  })
  expect(started.status(), await started.text()).toBe(201)
  return (await started.json()).data.id as string
}

/** Hearing on, through the mock OpenRouter, with Codex hearing for itself or not. */
async function allowHearing(
  request: APIRequestContext,
  baseUrl: string,
  codex: boolean,
) {
  await tool(request, 'app_hearing_settings', {
    allowed: true,
    provider: 'openrouter',
    model: '',
    openrouterBaseUrl: baseUrl,
    openrouterApiKey: OPENROUTER_KEY,
    codex,
  })
}

/** The proposal a session saved, once it has. */
async function proposalOf(request: APIRequestContext, sessionId: string) {
  let saved: Proposal | undefined
  await expect
    .poll(
      async () => {
        const { proposals } = await tool<{ proposals: Proposal[] }>(
          request,
          'proposal_list',
        )
        saved = proposals.find((p) => p.sessionId === sessionId)
        return saved
      },
      { timeout: 30_000 },
    )
    .toBeTruthy()
  return saved as Proposal
}

test.describe('Mixing: agents hear clips (audio_hear)', () => {
  let provider: MockHearingProvider
  let captureId = ''

  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect(connected.status()).toBe(200)
    provider = await startMockHearingProvider(HEARD)
    const capture = await tool<{ id: string }>(request, 'audio_capture', {
      channels: [1],
      seconds: 2,
    })
    captureId = capture.id
  })

  test.beforeEach(async ({ page, request }) => {
    await closeTerminals(request)
    removeFakeAgents()
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await closeTerminals(request)
    removeFakeAgents()
    await tool(request, 'app_hearing_settings', {
      allowed: false,
      provider: 'gemini',
      openrouterApiKey: '',
    })
    // None, as on a new computer: other specs share this server.
    const deleted = await request.delete(
      '/api/settings/app_settings/mixing_hearing',
    )
    expect(deleted.ok(), await deleted.text()).toBe(true)
    await request.post('/api/mixing/disconnect')
    await provider.close()
  })

  test('off by default: audio_hear is refused and nothing leaves the computer', async ({
    request,
  }) => {
    const settings = await tool<{ allowed: boolean; canAllow: boolean }>(
      request,
      'app_hearing_settings',
    )
    expect(settings.allowed).toBe(false)
    expect(settings.canAllow).toBe(true)

    const refused = await request.post('/api/mixing/tools/audio_hear', {
      data: { captureId, track: 1, question: 'Is it muddy?' },
    })
    expect(refused.status()).toBe(403)
    expect(await refused.text()).toContain(
      'Settings › Mixing › Listening and analysis',
    )
    expect(provider.requests).toHaveLength(0)
  })

  test('only an administrator turns it on or chooses where clips go; anyone who sets up Mixing can turn it off', async ({
    request,
    baseURL,
  }) => {
    const userId = await createUser(request, [
      'mixing.view',
      'mixing.control',
      'mixing.setup',
    ])
    const token = await loginToken(baseURL as string, userId)
    const call = (input: object) =>
      rawRequest(baseURL as string, '/api/mixing/tools/app_hearing_settings', {
        method: 'POST',
        headers: {
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      })
    expect((await call({ allowed: true })).status).toBe(403)
    expect((await call({ provider: 'openai' })).status).toBe(403)
    expect((await call({ allowed: false })).status).toBe(200)
  })

  test('in Settings › Mixing › Listening and analysis the administrator turns it on for OpenRouter: the key is sealed, and the page says audio leaves the computer', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/analysis')
    const card = page.getByTestId('mixing-hearing')
    await expect(card).toBeVisible()
    await expect(page.getByTestId('mixing-hearing-sends')).toHaveCount(0)

    await page.getByTestId('mixing-hearing-provider').click()
    await page
      .getByTestId('mixing-hearing-provider-option')
      .and(page.locator('[data-value="openrouter"]'))
      .click()
    await expect(card).toContainText('Save an OpenRouter key below first.')
    const address = page.getByTestId('mixing-hearing-openrouter-address')
    await address.fill(provider.baseUrl)
    await address.blur()
    await page.getByTestId('mixing-hearing-openrouter-key').fill(OPENROUTER_KEY)
    await page.getByTestId('mixing-hearing-openrouter-key-save').click()
    await expect(card).toContainText('A key is saved.')

    await page.getByTestId('mixing-hearing-allow').click()
    await expect(page.getByTestId('mixing-hearing-sends')).toHaveText(
      'On: clips leave this computer for Gemini through OpenRouter (~google/gemini-flash-latest).',
    )

    // The key never comes back: only that it is set.
    const read = await request.post('/api/mixing/tools/app_hearing_settings', {
      data: {},
    })
    const text = await read.text()
    expect(text).not.toContain(OPENROUTER_KEY)
    expect(JSON.parse(text).data.keys.openrouter).toBe(true)
    const stored = await request.get(
      '/api/settings/app_settings/mixing_hearing',
    )
    expect(await stored.text()).not.toContain(OPENROUTER_KEY)

    // Romanian, and the dark theme, read the same.
    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(page.getByTestId('mixing-hearing-sends')).toHaveText(
      'Pornit: fragmentele pleacă de pe acest calculator la Gemini prin OpenRouter (~google/gemini-flash-latest).',
    )
  })

  test("Claude Code hears a clip through the provider: the clip reaches the model, the chat says it left, and the answer is a proposal's evidence for the console", async ({
    page,
    request,
  }) => {
    await allowHearing(request, provider.baseUrl, true)
    installFakeAgent('claude')
    const before = provider.requests.length
    const sessionId = await startChat(
      request,
      'claude-code',
      `hear ${captureId}`,
    )

    const saved = await proposalOf(request, sessionId)
    expect(saved.evidence).toBe(
      `OpenRouter (~google/gemini-flash-latest) heard: ${HEARD}`,
    )
    expect(saved.target.kind).toBe('console')

    const sent = provider.requests.slice(before)
    expect(sent).toHaveLength(1)
    expect(sent[0]?.path).toBe('/api/v1/chat/completions')
    expect(sent[0]?.authorization).toBe(`Bearer ${OPENROUTER_KEY}`)
    expect(sent[0]?.model).toBe('~google/gemini-flash-latest')
    expect(sent[0]?.audio).toHaveLength(1)
    expect(sent[0]?.audio[0]?.format).toBe('wav')
    // 3 s of 16-bit mono at 48 kHz, and its header.
    expect(sent[0]?.audio[0]?.bytes).toBeGreaterThan(48_000 * 2 * 1.5)

    await page.goto('/mixing?view=agents')
    await expect(
      page.getByTestId('mixing-conversation-notice').filter({
        hasText: 'went to OpenRouter (~google/gemini-flash-latest) to be heard',
      }),
    ).toBeVisible()
    await expect(page.getByText(/heard/).first()).toBeVisible()
    await tool(request, 'app_proposal_decide', {
      id: (saved as unknown as { id: string }).id,
      decision: 'dismiss',
    })
  })

  test('Codex runs on GPT-6.3 Astra and hears the clip itself, in its own turn: nothing goes to the provider', async ({
    request,
  }) => {
    await allowHearing(request, provider.baseUrl, true)
    installFakeAgent('codex')
    const before = provider.requests.length
    const sessionId = await startChat(request, 'codex', `hear ${captureId}`)

    const saved = await proposalOf(request, sessionId)
    expect(fakeCodexOverrides().at(-1)).toContain("model='gpt-6.3-astra'")
    expect(saved.evidence).toMatch(/^Heard myself \(hear-1-\d+\.wav\)$/)
    const steered = fakeCodexSteers().at(-1)
    const audio = steered?.input.find((part) => part.type === 'localAudio')
    expect(audio?.path && existsSync(audio.path)).toBe(true)
    expect(steered?.input[0]?.text).toContain('Is it muddy?')
    expect(provider.requests).toHaveLength(before)
    await tool(request, 'app_proposal_decide', {
      id: (saved as unknown as { id: string }).id,
      decision: 'dismiss',
    })

    // With Codex's own hearing off, a new chat keeps Codex's default model.
    await tool(request, 'app_hearing_settings', { codex: false })
    await closeTerminals(request)
    const starts = fakeCodexOverrides().length
    await startChat(request, 'codex', 'hello')
    await expect.poll(() => fakeCodexOverrides().length).toBe(starts + 1)
    expect(fakeCodexOverrides().at(-1)?.join(' ')).not.toContain('model=')
  })
})
