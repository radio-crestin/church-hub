import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  fakeCodexHeard,
  fakeCodexThreads,
  finishFakeCodexSignIn,
  installFakeAgent,
  removeFakeAgents,
  setFakeCodexEar,
} from './helpers/fake-agents'
import { createUser, loginToken } from './helpers/mixing-user'
import {
  type MockHearingProvider,
  startMockHearingProvider,
} from './helpers/mock-hearing-provider'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Hearing for the mixing agents (CH-327, CH-413): audio_hear sends a
 * capture's clip to be heard, on unless someone turned it off (Settings ›
 * Mixing › Listening and analysis). This computer's Codex hears it with its ChatGPT sign-in
 * and no key, in a thread that can do nothing but listen, whichever agent
 * asks; or a service with a key, once an administrator chooses one (here a
 * stand-in OpenRouter). Either way the chat says what left and where, and
 * what was heard becomes a proposal's evidence for its mixer. What a fresh or
 * an updated install starts with is in mixing-agents-defaults.api.spec.ts.
 */

test.describe.configure({ mode: 'serial' })

const HEARD = 'Muddy around 300 Hz, a little boxy; no feedback.'
const OPENROUTER_KEY = 'sk-or-e2e-hearing-key'

interface Proposal {
  id: string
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

/** Hearing on, through the mock OpenRouter. */
async function hearThroughOpenRouter(
  request: APIRequestContext,
  baseUrl: string,
) {
  await tool(request, 'app_hearing_settings', {
    allowed: true,
    provider: 'openrouter',
    model: '',
    openrouterBaseUrl: baseUrl,
    openrouterApiKey: OPENROUTER_KEY,
  })
}

/** Hearing as it is until someone changes it: on, through Codex. */
async function hearThroughCodex(request: APIRequestContext) {
  await tool(request, 'app_hearing_settings', {
    allowed: true,
    provider: 'codex',
    openrouterApiKey: '',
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
    await hearThroughCodex(request)
    await request.post('/api/mixing/disconnect')
    await provider.close()
  })

  test('Codex hears for every agent, with no key and nothing else it could do, and the chat says the clip left', async ({
    page,
    request,
  }) => {
    for (const agent of ['codex', 'claude-code'] as const) {
      removeFakeAgents()
      installFakeAgent('codex')
      installFakeAgent('claude')
      setFakeCodexEar({ says: HEARD })
      const sessionId = await startChat(request, agent, `hear ${captureId}`)
      const saved = await proposalOf(request, sessionId)
      expect(saved.evidence).toContain('Codex (gpt-e2e-ear)')
      expect(saved.evidence).toContain(HEARD)
      expect(saved.target.kind).toBe('console')

      const heard = fakeCodexHeard()
      expect(heard).toHaveLength(1)
      expect(heard[0]?.text).toContain('Is it muddy?')
      // 2 s or more of 16-bit mono at 48 kHz.
      expect(heard[0]?.bytes).toBeGreaterThan(48_000 * 2 * 1.5)
      expect(heard[0]?.keys).toEqual([])
      expect(heard[0]?.thread).toMatchObject({
        model: 'gpt-e2e-ear',
        ephemeral: true,
        environments: [],
        sandbox: 'read-only',
        approvalPolicy: 'never',
        config: {
          mcp_servers: {
            'church-hub': { enabled: false },
            mail: { enabled: false },
          },
          features: { shell_tool: false, apps: false, plugins: false },
          web_search: 'disabled',
        },
      })
      if (agent === 'codex') {
        // Its own chat stays on the model the person chose.
        expect(fakeCodexThreads().at(-1)).not.toHaveProperty('model')
      }
      await page.goto('/mixing?view=agents')
      await expect(
        page.getByTestId('mixing-conversation-notice').filter({
          hasText: 'went to Codex (gpt-e2e-ear) to be heard',
        }),
      ).toBeVisible()
      await tool(request, 'app_proposal_decide', {
        id: saved.id,
        decision: 'dismiss',
      })
      await closeTerminals(request)
    }
    expect(provider.requests).toHaveLength(0)
  })

  test('an agent listens to a channel by itself, and the chat says to what, in plain words', async ({
    page,
    request,
  }) => {
    installFakeAgent('claude')
    await startChat(request, 'claude-code', 'listen to channel 1')
    await page.goto('/mixing?view=agents')
    await expect(
      page.getByTestId('mixing-conversation-notice').filter({
        hasText:
          /^Listening to Ch 1.* for 2 s\. The hall and the stream hear no difference\.$/,
      }),
    ).toBeVisible()
    await expect(page.getByTestId('mixing-conversation')).toContainText(
      /Ch 1 .*on its own, after its processing, before the fader/,
    )
  })

  test("turned off, or where Codex can't listen, nothing is sent and the agent is told to measure; what OpenAI refuses is said as it is", async ({
    request,
  }) => {
    const hear = () =>
      request.post('/api/mixing/tools/audio_hear', {
        data: { captureId, track: 1, question: 'Is it muddy?' },
      })
    await tool(request, 'app_hearing_settings', { allowed: false })
    installFakeAgent('codex')
    const off = await hear()
    expect(off.status()).toBe(403)
    expect(await off.text()).toContain(
      'Settings › Mixing › Listening and analysis',
    )
    await tool(request, 'app_hearing_settings', { allowed: true })

    const cases = [
      { ear: { account: null }, says: "Codex isn't signed in" },
      { ear: { account: 'apiKey' as const }, says: 'only a ChatGPT sign-in' },
      { ear: { audio: false }, says: 'too old to take sound in' },
    ]
    for (const { ear, says } of cases) {
      setFakeCodexEar(ear)
      const refused = await hear()
      expect(refused.status(), says).toBe(409)
      const text = await refused.text()
      expect(text).toContain(says)
      expect(text).toContain('audio_analyze')
    }
    expect(fakeCodexHeard()).toHaveLength(0)

    setFakeCodexEar({ refuses: 'Audio input is not supported by this model' })
    const failed = await hear()
    expect(failed.status()).toBe(409)
    expect(await failed.text()).toContain(
      'Audio input is not supported by this model',
    )

    removeFakeAgents()
    const missing = await hear()
    expect(missing.status()).toBe(409)
    expect(await missing.text()).toContain("Codex isn't installed")
    expect(provider.requests).toHaveLength(0)
  })

  test('Settings › Mixing › Listening and analysis: on, it says clips go to OpenAI, and one button sets up what is missing', async ({
    page,
    request,
  }) => {
    await hearThroughCodex(request)
    await page.goto('/settings/mixing/analysis')
    await expect(page.getByTestId('mixing-hearing-allow')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(page.getByTestId('mixing-hearing-sends')).toContainText(
      'Short clips go to OpenAI',
    )
    await expect(page.getByTestId('mixing-hearing-model')).toHaveCount(0)
    const codex = page.getByTestId('mixing-hearing-codex')
    await expect(codex).toHaveAttribute('data-state', 'notInstalled')
    await expect(codex.getByRole('button')).toHaveText('Get Codex')

    installFakeAgent('codex')
    setFakeCodexEar({ account: null })
    await page.reload()
    await expect(codex).toHaveAttribute('data-state', 'signedOut')
    await expect(codex.getByRole('button')).toHaveText('Sign in with ChatGPT')
    await page
      .context()
      .route('https://auth.openai.test/**', (route) =>
        route.fulfill({ body: 'Sign in' }),
      )
    const [signInPage] = await Promise.all([
      page.waitForEvent('popup'),
      codex.getByRole('button').click(),
    ])
    await signInPage.waitForURL('**/codex-sign-in')
    // Once the person signed in there, this page knows by itself.
    finishFakeCodexSignIn()
    await expect(codex).toHaveAttribute('data-state', 'ready')
    await expect(codex.getByRole('button')).toHaveCount(0)

    // Off: nothing about Codex, and it stays off.
    await page.getByTestId('mixing-hearing-allow').click()
    await expect(codex).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('mixing-hearing-allow')).toHaveAttribute(
      'aria-checked',
      'false',
    )
    await page.getByTestId('mixing-hearing-allow').click()
    await expect(codex).toBeVisible()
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
    const signIn = await rawRequest(
      baseURL as string,
      '/api/mixing/tools/app_hearing_codex_sign_in',
      {
        method: 'POST',
        headers: {
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    )
    expect(signIn.status).toBe(403)
    // Nor sideways, through the plain settings.
    const sideways = await request.post('/api/settings/app_settings', {
      data: { key: 'mixing_hearing', value: '{"allowed":true}' },
    })
    expect(sideways.status()).toBe(403)
    await hearThroughCodex(request)
  })

  test('in Settings › Mixing › Listening and analysis the administrator chooses OpenRouter: the key is sealed, and the page says audio leaves the computer', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/analysis')
    const card = page.getByTestId('mixing-hearing')
    await expect(card).toBeVisible()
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
    await hearThroughOpenRouter(request, provider.baseUrl)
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
      id: saved.id,
      decision: 'dismiss',
    })
  })
})
