import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { waitForAgentWriteWindow } from './helpers/agent-write-window'
import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { openAgent } from './helpers/open-agent'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing › Agents, "See what it changed" (CH-413): the changes of the
 * session it is pressed in, however many others were made since, or that it
 * made none; all of that agent's, once its session is gone; everyone's as
 * before. On the practice mixer, with a stand-in for Claude Code.
 */

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

async function openClaude(page: Page) {
  await openAgent(page, 'claude-code')
  await expect(page.getByTestId('mixing-conversation')).toHaveAttribute(
    'data-can-input',
    'true',
  )
}

/** Asks the agent for something and waits for its turn to end. */
async function ask(page: Page, text: string) {
  const ends = page.getByTestId('mixing-conversation-end')
  const before = await ends.count()
  await page.getByTestId('mixing-conversation-input').fill(text)
  await page.getByTestId('mixing-conversation-send').click()
  await expect(ends).toHaveCount(before + 1)
}

/** What the person moves on the mixer: every channel's fader, so more than a page of the log. */
async function moveFaders(request: APIRequestContext, levels: number[]) {
  for (const value of levels) {
    const changes = Array.from({ length: 32 }, (_, i) => ({
      target: { kind: 'channel', number: i + 1 },
      param: 'level',
      value,
    }))
    const res = await request.post('/api/mixing/apply', { data: { changes } })
    expect(res.ok(), await res.text()).toBe(true)
  }
}

const pane = (page: Page) => page.getByTestId('mixing-changes')
const rows = (page: Page) => pane(page).getByTestId(/^mixing-change-\d+$/)
const seeChanges = (page: Page) =>
  page.getByTestId('mixing-conversation-open-changes').last().click()
const scope = (page: Page, id: string) =>
  page.getByTestId(`mixing-changes-scope-${id}`)

test.describe('Mixing › Agents: what the agent changed', () => {
  test.beforeEach(async ({ page, request }) => {
    await closeAll(request)
    installFakeAgent('claude')
    await setAppLanguage(page, 'en')
    await connectFreshPracticeMixer(request)
  })
  test.afterEach(async ({ request }) => {
    await closeAll(request)
    await request.post('/api/mixing/disconnect')
    removeFakeAgents()
  })

  test('a session that changed nothing says so, and one that did shows its own changes behind many others', async ({
    page,
    request,
  }) => {
    await moveFaders(request, [-7])
    await openClaude(page)
    // Beside the chat, in the guides' place.
    await openAgentSection(page, 'changes')
    await page.getByTestId('mixing-agent-all-changes').click()
    await expect(scope(page, 'everyone')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    // One row for the faders moved together, not one for each.
    await expect(
      pane(page).getByTestId('mixing-change-group').first(),
    ).toBeVisible()

    // It only read the mixer: nothing to see under that step, and its own
    // session says so, though others changed a lot.
    await ask(page, 'look at the mixer')
    await expect(
      page.getByTestId('mixing-conversation-tool').last(),
    ).toHaveAttribute('data-status', 'done')
    await expect(
      page.getByTestId('mixing-conversation-open-changes'),
    ).toHaveCount(0)
    await scope(page, 'session').click()
    await expect(page.getByTestId('mixing-changes-empty')).toHaveText(
      "Claude hasn't changed anything on the mixer in this session.",
    )

    // It pans a channel: there at once, and after two more pages of the log.
    await waitForAgentWriteWindow(request)
    await ask(page, 'mix please')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page)).toContainText('Pan')
    await moveFaders(request, [-12, -20, -30, -40])
    await page.reload()
    await seeChanges(page)
    await expect(scope(page, 'session')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page)).toContainText('Pan')

    // Seen as its terminal, it is the same session.
    await page.getByTestId('mixing-session-mode-terminal').click()
    await expect(page.getByTestId('mixing-conversation')).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
  })

  test("once its session is gone, the agent's changes are still there for the next one", async ({
    page,
    request,
  }) => {
    await openClaude(page)
    await waitForAgentWriteWindow(request)
    await ask(page, 'mix please')
    await seeChanges(page)
    await expect(rows(page)).toHaveCount(1)
    const id = await rows(page).getAttribute('data-testid')

    await page.goto('/mixing?view=mixer')
    await closeAll(request)
    await openClaude(page)
    await ask(page, 'look at the mixer')
    await scope(page, 'session').click()
    await expect(page.getByTestId('mixing-changes-empty')).toBeVisible()
    await scope(page, 'agent').click()
    await expect(pane(page).getByTestId(id as string)).toBeVisible()
  })

  test("a change set the agent takes back, or a person applies for it, is its session's too", async ({
    page,
    request,
  }) => {
    await openClaude(page)
    await waitForAgentWriteWindow(request)
    await ask(page, 'mix please')
    const list = await request.get('/api/mixing/terminals')
    const session = (await list.json()).data.terminals[0].id as string
    const ofSession = async () => {
      const res = await request.get(`/api/mixing/changes?session=${session}`)
      return (await res.json()).data.changes as {
        id: number
        source: string
        change: { param: string }
      }[]
    }
    const [pan] = await ofSession()
    await ask(page, `tool osc_undo_change {"changeId":${pan.id}}`)
    await expect
      .poll(async () => (await ofSession()).map((c) => c.source))
      .toEqual(['undo', 'ai'])

    await ask(
      page,
      `tool proposal_save ${JSON.stringify({
        reason: 'Softer pan',
        changes: [{ target: 'channel:6', param: 'mix/pan', value: 33 }],
      })}`,
    )
    const tool = async (name: string, data: object) =>
      (await (await request.post(`/api/mixing/tools/${name}`, { data })).json())
        .data
    const { proposals } = await tool('proposal_list', {})
    const { id } = proposals.find(
      (p: { reason: string }) => p.reason === 'Softer pan',
    )
    await tool('app_proposal_decide', { id, decision: 'apply' })
    await expect
      .poll(async () => (await ofSession()).map((c) => c.source))
      .toEqual(['ai', 'undo', 'ai'])
  })
})
