// Temporary: films CH-325's demo and screenshots. Never committed.
import { renameSync } from 'node:fs'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

const OUT =
  '/home/sf/projects/church-hub/.superfactory/worktrees/T-325/.demo/T-325/rec'
const SIZE = { width: 1920, height: 1080 }

async function asAgent(request: APIRequestContext) {
  const res = await request.get('/api/mixing/agents/connection')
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

async function film(
  browser: Browser,
  name: string,
  run: (page: Page) => Promise<void>,
  theme: 'light' | 'dark' = 'light',
) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: SIZE,
    recordVideo: { dir: OUT, size: SIZE },
    storageState: test.info().project.use.storageState as string,
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.addInitScript((t) => {
    localStorage.setItem('church-hub-theme', t)
  }, theme)
  await run(page)
  await page.waitForTimeout(1200)
  const video = page.video()
  await context.close()
  renameSync((await video?.path()) as string, `${OUT}/${name}.webm`)
}

async function shot(
  browser: Browser,
  name: string,
  theme: 'light' | 'dark',
  viewport: { width: number; height: number },
  lang: 'en' | 'ro' = 'en',
) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport,
    storageState: test.info().project.use.storageState as string,
  })
  const page = await context.newPage()
  await setAppLanguage(page, lang)
  await page.addInitScript((t) => {
    localStorage.setItem('church-hub-theme', t)
  }, theme)
  await page.goto('/mixing?view=mixer')
  await openAgentSection(page, 'proposals')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}/${name}.png` })
  await context.close()
}

test('CH-325 demo', async ({ browser, request }) => {
  test.setTimeout(600_000)
  await connectFreshPracticeMixer(request)
  await request.post('/api/mixing/locks/resume', { data: { all: true } })
  for (const p of (await tool(request, 'proposal_list', {})).proposals) {
    if (p.status === 'pending')
      await tool(request, 'app_proposal_decide', {
        id: p.id,
        decision: 'dismiss',
      })
  }
  removeFakeAgents()
  installFakeAgent('claude')
  await tool(request, 'osc_set_parameter', {
    changes: [
      { target: 'channel:13', param: 'level', value: -10 },
      { target: 'channel:14', param: 'level', value: -12 },
      { target: 'channel:15', param: 'level', value: -12 },
    ],
  })
  await request.post('/api/mixing/locks/resume', { data: { all: true } })

  // 1. A Mix review session tries to write, is refused, and proposes.
  await film(browser, 'review', async (page) => {
    await page.goto('/mixing?view=agents')
    await page.waitForTimeout(1000)
    const started = await request.post('/api/mixing/terminals', {
      data: {
        agent: 'claude-code',
        mode: 'conversation',
        review: true,
        prompt: 'review the vocal mix and propose what to change',
      },
    })
    expect(started.status()).toBe(201)
    await expect(
      page.getByText('so I proposed it instead').first(),
    ).toBeVisible({
      timeout: 30_000,
    })
    await page.waitForTimeout(1500)
    const tools = page.getByTestId('mixing-conversation-tool')
    await tools.first().getByRole('button').first().click()
    await page.waitForTimeout(2500)
  })

  const agent = await asAgent(request)
  await tool(agent, 'proposal_save', {
    reason: 'Bring the lead vocal up 4 dB',
    evidence:
      'Vocal at −24 LUFS, 6 dB under the band; no feedback risk at +4 dB',
    changes: [{ target: 'channel:13', param: 'level', value: -6 }],
  })
  await tool(agent, 'proposal_save', {
    reason: 'Add a de-esser on the stream',
    evidence: 'Sibilance at 7.2 kHz, +5 dB on the stream feed',
    changes: [{ target: 'channel:13', param: 'level', value: -6 }],
    mixer: { kind: 'virtual', id: 'virtual' },
  })

  await shot(browser, 'light-desktop', 'light', { width: 1440, height: 900 })
  await shot(browser, 'dark-desktop', 'dark', { width: 1440, height: 900 })
  await shot(browser, 'light-phone', 'light', { width: 390, height: 844 })
  await shot(browser, 'dark-phone', 'dark', { width: 390, height: 844 })
  await shot(
    browser,
    'ro-dark-desktop',
    'dark',
    { width: 1440, height: 900 },
    'ro',
  )

  // 2. The proposals, each tagged with its mixer.
  await film(browser, 'proposals', async (page) => {
    await page.goto('/mixing?view=mixer')
    await openAgentSection(page, 'proposals')
    await page.waitForTimeout(4000)
  })

  // 3. Apply, then Undo in Changes; Dismiss.
  await film(browser, 'apply', async (page) => {
    await page.goto('/mixing?view=mixer')
    await openAgentSection(page, 'proposals')
    await page.waitForTimeout(1500)
    await page
      .getByTestId('mixing-proposal')
      .filter({ hasText: 'Bring the lead vocal up 4 dB' })
      .getByTestId('mixing-proposal-apply')
      .click()
    await page.waitForTimeout(2500)
    await openAgentSection(page, 'changes')
    await page.waitForTimeout(2000)
    const undo = page.locator('[data-testid$="-undo"]').first()
    await undo.click()
    await page.waitForTimeout(2500)
    await page
      .getByTestId('mixing-proposal')
      .filter({ hasText: 'Add a de-esser on the stream' })
      .getByTestId('mixing-proposal-dismiss')
      .click()
    await page.waitForTimeout(2000)
  })

  await tool(agent, 'proposal_save', {
    reason: 'Choir left up 2 dB',
    changes: [{ target: 'channel:14', param: 'level', value: -10 }],
  })
  await tool(agent, 'proposal_save', {
    reason: 'Choir right up 3 dB',
    changes: [{ target: 'channel:15', param: 'level', value: -9 }],
  })
  // 4. Apply all.
  await film(browser, 'applyall', async (page) => {
    await page.goto('/mixing?view=mixer')
    await openAgentSection(page, 'proposals')
    await page.waitForTimeout(2000)
    await page.getByTestId('mixing-proposals-apply-all').click()
    await page.waitForTimeout(3500)
  })
  await agent.dispose()
  const list = await request.get('/api/mixing/terminals')
  for (const t of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${t.id}`)
  }
  removeFakeAgents()
})
