import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { waitForAgentWriteWindow } from './helpers/agent-write-window'
import { setAppLanguage } from './helpers/app-language'
import {
  fakeAgentCalls,
  fakeCodexResumes,
  fakeCodexThreads,
  installFakeAgent,
  removeFakeAgents,
  signOutFakeCodex,
} from './helpers/fake-agents'
import { mixingPane } from './helpers/mixing-panes'
import { openAgent } from './helpers/open-agent'

/**
 * Mixing › Agents as a conversation (CH-282): Claude Code and Codex run
 * headless, their words in Markdown, their tools folded, their permission
 * prompts and questions as buttons; Stop ends a turn; files go with a
 * message; the same session switches to its terminal and back. The
 * stand-ins (helpers/fake-claude-stream.mjs, fake-codex-app-server.mjs)
 * speak the real protocols; the real programs never run.
 */

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

async function startAgent(page: Page, agent: 'claude-code' | 'codex') {
  await openAgent(page, agent)
  const conversation = page.getByTestId('mixing-conversation')
  await expect(conversation).toHaveAttribute('data-connected', 'true')
  await expect(conversation).toHaveAttribute('data-can-input', 'true')
  return conversation
}

/** Keeps a session's chat from connecting until the returned call. */
async function holdConnecting(page: Page) {
  const { promise: held, resolve: connect } = Promise.withResolvers<void>()
  await page.route('**/api/mixing/terminals/*/ticket', async (route) => {
    await held
    await route.continue()
  })
  return connect
}

interface LoggedChange {
  id: number
  source: string
  agent: string | null
  status: string
  after: unknown
}

async function loggedChanges(request: APIRequestContext) {
  const res = await request.get('/api/mixing/changes?limit=50')
  return (await res.json()).data.changes as LoggedChange[]
}

async function newestChangeId(request: APIRequestContext) {
  const [newest] = await loggedChanges(request)
  return newest?.id ?? 0
}

/** The change Claude Code made over MCP after `since`; the mixer's own echoes may come after it. */
async function agentChangeSince(request: APIRequestContext, since: number) {
  let found: LoggedChange | undefined
  await expect
    .poll(async () => {
      found = (await loggedChanges(request)).find(
        (c) => c.id > since && c.source === 'ai' && c.agent === 'Claude Code',
      )
      return found
    })
    .toBeTruthy()
  return found as LoggedChange
}

async function write(page: Page, text: string) {
  await page.getByTestId('mixing-conversation-input').fill(text)
  await page.getByTestId('mixing-conversation-send').click()
}

test.describe('Mixing › Agents: a conversation', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    await closeAll(request)
    removeFakeAgents()
    installFakeAgent('claude')
    installFakeAgent('codex')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    await request.post('/api/mixing/disconnect')
    removeFakeAgents()
  })

  test.beforeEach(async ({ page, request }) => {
    await closeAll(request)
    await setAppLanguage(page, 'en')
  })

  test('Claude Code answers in Markdown, asks before a tool, mixes, asks a question, and stops when told', async ({
    page,
    request,
  }) => {
    const connect = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await connect.json()).data.state).toBe('connected')
    await startAgent(page, 'claude-code')
    await expect(page.getByText('Write to Claude')).toBeVisible()
    // Nobody wrote yet: a tap on a start says it.
    const starts = page.getByTestId('mixing-conversation-starts')
    await expect(starts.getByRole('button')).toHaveText([
      'What should I do next?',
      'Mix everything together',
      'Make the voices clear',
      'Check how it sounds now',
    ])
    await starts
      .getByRole('button', { name: 'Mix everything together' })
      .click()
    await expect(page.getByTestId('mixing-conversation-user')).toHaveText(
      'Mix everything together',
    )
    await expect(starts).toHaveCount(0)
    await expect(
      page.getByTestId('mixing-conversation-end').last(),
    ).toHaveAttribute('data-ok', 'true')

    // Enter sends; the reply is Markdown, drawn as such.
    await page.getByTestId('mixing-conversation-input').fill('hello hub')
    await page.keyboard.press('Enter')
    await expect(
      page.getByTestId('mixing-conversation-user').last(),
    ).toHaveText('hello hub')
    const reply = page.getByTestId('mixing-conversation-text').last()
    await expect(reply.locator('strong')).toHaveText('Echo:')
    await expect(reply).toContainText('hello hub')
    await expect(
      page.getByTestId('mixing-conversation-end').last(),
    ).toHaveAttribute('data-ok', 'true')

    // A permission prompt: Allow runs the tool, its result folded under it.
    await write(page, 'please ask first')
    const ask = page.getByTestId('mixing-conversation-ask').last()
    await expect(ask).toHaveAttribute('data-status', 'pending')
    await expect(ask).toContainText('echo church-42')
    await page.getByTestId('mixing-conversation-allow').click()
    await expect(ask).toHaveAttribute('data-status', 'allowed')
    const tool = page.getByTestId('mixing-conversation-tool').last()
    await expect(tool).toHaveAttribute('data-status', 'done')
    await tool.getByRole('button').first().click()
    await expect(tool.locator('pre')).toHaveText('church-42')
    await expect(page.getByText('Ran it.', { exact: true })).toBeVisible()

    // Allow always lets that one command go from now on, in this session
    // only, and never switches the mode; Deny refuses.
    await write(page, 'ask always')
    await page.getByTestId('mixing-conversation-allow-always').click()
    await expect(
      page.getByText(
        `Ran it, and I may from now on: ${JSON.stringify([
          {
            type: 'addRules',
            rules: [{ toolName: 'Bash', ruleContent: 'echo church-42' }],
            behavior: 'allow',
            destination: 'session',
          },
        ])}`,
      ),
    ).toBeVisible()
    // Also one that reaches outside the session's folder, and there alone.
    await write(page, 'ask outside')
    await page.getByTestId('mixing-conversation-allow-always').click()
    const asks = page.getByTestId('mixing-conversation-ask')
    const asked = await asks.count()
    const ran = page.getByText('Ran it.', { exact: true })
    const times = await ran.count()
    await write(page, 'ask outside')
    await expect(ran).toHaveCount(times + 1)
    await expect(asks).toHaveCount(asked)

    // A long command is shown to its end before it is allowed.
    await write(page, 'ask long')
    await expect(ask).toContainText('&& echo the-end')
    await page.getByTestId('mixing-conversation-deny').click()
    await expect(page.getByText("Fine, I won't.")).toBeVisible()
    await write(page, 'ask again')
    await page.getByTestId('mixing-conversation-deny').click()
    await expect(page.getByText("Fine, I won't.")).toHaveCount(2)
    await expect(
      page.getByTestId('mixing-conversation-tool').last(),
    ).toHaveAttribute('data-status', 'failed')

    // A mixing tool reads as Mixing; its change, the agent's own, is in the
    // Changes pane on the right, which See what it changed opens.
    // Channel 5 starts centred with nobody's hand on it, whatever ran before
    // on this practice mixer, so the agent's pan is a change it may make.
    const changes = page.getByTestId('mixing-pane-changes')
    const centred = await request.post('/api/mixing/tools/mixing_channels', {
      data: { channels: [{ target: 'channel:5', pan: 0 }] },
    })
    expect(centred.ok(), await centred.text()).toBe(true)
    await waitForAgentWriteWindow(request)
    const since = await newestChangeId(request)
    await write(page, 'mix it')
    const mixing = page.getByTestId('mixing-conversation-tool').last()
    await expect(mixing).toContainText('Mixing · mixing channels')
    await expect(mixing).toHaveAttribute('data-status', 'done')
    const agentChange = await agentChangeSince(request, since)
    expect(agentChange).toMatchObject({ status: 'applied', after: -20 })
    await expect(changes).toHaveCount(0)
    await mixing.getByTestId('mixing-conversation-open-changes').click()
    await expect(
      changes.getByTestId(`mixing-change-${agentChange.id}`),
    ).toBeVisible()
    // Closed, the guides are back in its place.
    await changes.getByRole('button', { name: 'Close Changes' }).click()
    await expect(changes).toHaveCount(0)
    await expect(page.getByTestId('mixing-pane-guides')).toBeVisible()

    // A question: its choices as buttons, then Answer.
    await write(page, 'a question please')
    const question = page.getByTestId('mixing-conversation-question')
    await expect(question).toContainText('Which mix?')
    await question.getByRole('button', { name: /Sunday/ }).click()
    await page.getByTestId('mixing-conversation-answer').click()
    await expect(page.getByText('You chose Sunday.')).toBeVisible()
    await expect(question).toHaveAttribute('data-status', 'answered')

    // A long turn: Stop interrupts it.
    await write(page, 'a slow job')
    await expect(page.getByTestId('mixing-conversation-working')).toBeVisible()
    await page.getByTestId('mixing-conversation-stop').click()
    await expect(
      page.getByTestId('mixing-conversation-end').last(),
    ).toHaveAttribute('data-ok', 'false')
    await expect(page.getByTestId('mixing-conversation-send')).toBeVisible()
  })

  test('files dropped on the conversation go with the next message, a picture as a picture', async ({
    page,
  }) => {
    await startAgent(page, 'claude-code')
    const drop = await page.evaluateHandle(() => {
      const data = new DataTransfer()
      // A 1×1 PNG.
      const png = Uint8Array.from(
        atob(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        ),
        (char) => char.charCodeAt(0),
      )
      data.items.add(new File([png], 'stage.png', { type: 'image/png' }))
      data.items.add(new File(['hymn 42'], 'order.txt', { type: 'text/plain' }))
      return data
    })
    const conversation = page.getByTestId('mixing-conversation')
    await conversation.dispatchEvent('dragenter', { dataTransfer: drop })
    await expect(page.getByTestId('mixing-conversation-drop')).toBeVisible()
    await conversation.dispatchEvent('drop', { dataTransfer: drop })
    await expect(
      page.getByTestId('mixing-conversation-attachment'),
    ).toHaveCount(2)
    await write(page, 'here are the files')
    await expect(page.getByText('I got 2 files and 1 pictures.')).toBeVisible()
    await expect(page.getByTestId('mixing-conversation-user')).toContainText(
      'stage.png',
    )
    await expect(
      page.getByTestId('mixing-conversation-attachment'),
    ).toHaveCount(0)
  })

  test('the same session switches to its terminal and back, but not in the middle of a turn', async ({
    page,
  }) => {
    await startAgent(page, 'claude-code')
    await write(page, 'remember this')
    await expect(page.getByText('remember this').last()).toBeVisible()
    await expect(page.getByTestId('mixing-conversation-end')).toHaveCount(1)

    // Not while it works.
    await write(page, 'a slow job')
    await expect(page.getByTestId('mixing-conversation-working')).toBeVisible()
    await page.getByTestId('mixing-session-mode-terminal').click()
    await expect(page.getByTestId('mixing-session-mode-error')).toContainText(
      'stop it first',
    )
    await page.getByTestId('mixing-conversation-stop').click()
    await expect(page.getByTestId('mixing-conversation-working')).toHaveCount(0)

    // Its terminal resumes the same Claude Code session.
    const before = fakeAgentCalls('claude').length
    await page.getByTestId('mixing-session-mode-terminal').click()
    await expect(page.getByTestId('mixing-terminal')).toBeVisible()
    await expect(page.getByTestId('mixing-conversation')).toHaveCount(0)
    await expect.poll(() => fakeAgentCalls('claude').length).toBe(before + 1)
    const terminalCall = fakeAgentCalls('claude').at(-1) as string
    expect(terminalCall).toMatch(/--resume [0-9a-f-]{36}$/)
    expect(terminalCall).not.toContain('stream-json')

    // Back: the conversation comes from Claude Code's transcript.
    await page.getByTestId('mixing-session-mode-conversation').click()
    const conversation = page.getByTestId('mixing-conversation')
    await expect(conversation).toHaveAttribute('data-connected', 'true')
    await expect(
      page.getByTestId('mixing-conversation-user').first(),
    ).toHaveText('remember this')
    await expect(page.getByText('Echo:').first()).toBeVisible()
    expect(fakeAgentCalls('claude').at(-1)).toContain('--resume ')
  })

  test('a message written right after switching to the conversation, while the terminal still ends, is answered', async ({
    page,
  }) => {
    installFakeAgent('claude', { endsSlowly: true })
    try {
      await openAgent(page, 'claude-code', 'terminal')
      await expect(page.getByTestId('mixing-terminal')).toBeVisible()
      await page.getByTestId('mixing-session-mode-conversation').click()
      await write(page, 'written early')
      await expect(page.getByText('Echo: written early')).toBeVisible()
      await expect(page.getByTestId('mixing-conversation-working')).toHaveCount(
        0,
      )
    } finally {
      installFakeAgent('claude')
    }
  })

  test('the box says an administrator writes only to who may just watch, never while it still connects', async ({
    page,
  }) => {
    const box = page.getByTestId('mixing-conversation-input')
    let answer = () => {}
    const held = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route('**/api/mixing/terminals/*/ticket', async (route) => {
      await held
      await route.continue()
    })
    await openAgent(page, 'claude-code')
    await expect(box).toBeDisabled()
    await expect(box).toHaveAttribute('placeholder', 'Write to Claude…')
    answer()
    await expect(box).toBeEnabled()

    // The server says this person only watches.
    await page.routeWebSocket(/\/ws\/terminal/, (ws) => {
      const server = ws.connectToServer()
      server.onMessage((message) =>
        ws.send(
          typeof message === 'string'
            ? message.replace('"canInput":true', '"canInput":false')
            : message,
        ),
      )
    })
    await page.reload()
    await expect(box).toHaveAttribute('placeholder', /an administrator writes/)
    await expect(box).toBeDisabled()
  })

  test('Codex answers through its app server, and its approvals are Allow and Deny', async ({
    page,
  }) => {
    await startAgent(page, 'codex')
    await write(page, 'hello codex')
    await expect(page.getByText('Codex heard: hello codex')).toBeVisible()
    // A turn under a second is just Done.
    await expect(page.getByTestId('mixing-conversation-end')).toHaveText('Done')
    await write(page, 'ask to run')
    await expect(page.getByTestId('mixing-conversation-ask')).toContainText(
      'echo church-42',
    )
    // The person reads the prompt before answering: the turn is timed.
    await page.waitForTimeout(1500)
    await page.getByTestId('mixing-conversation-allow').click()
    const tool = page.getByTestId('mixing-conversation-tool').last()
    await expect(tool).toHaveAttribute('data-status', 'done')
    const end = page.getByTestId('mixing-conversation-end').last()
    await expect(end).toHaveAttribute('data-ok', 'true')
    await expect(end).toHaveText(/^Done in \d+ seconds?$/)
  })

  for (const agent of ['claude-code', 'codex'] as const) {
    test(`${agent} asks before it adds a Python package by name, each time, and Deny leaves it out`, async ({
      page,
    }) => {
      await startAgent(page, agent)
      await write(page, 'install some-package')
      const ask = page.getByTestId('mixing-conversation-ask').last()
      await expect(ask).toHaveAttribute('data-status', 'pending')
      await expect(ask).toContainText(/python.install/i)
      await expect(ask).toContainText('some-package')
      // Always would cover any package from then on.
      await expect(
        page.getByTestId('mixing-conversation-allow-always'),
      ).toHaveCount(0)
      await page.getByTestId('mixing-conversation-deny').click()
      await expect(ask).toHaveAttribute('data-status', 'denied')
      await expect(page.getByText("Then I won't install it.")).toBeVisible()

      await write(page, 'install other-package')
      await expect(ask).toContainText('other-package')
      await page.getByTestId('mixing-conversation-allow').click()
      await expect(ask).toHaveAttribute('data-status', 'allowed')
      await expect(page.getByText('It is being installed.')).toBeVisible()
    })
  }

  test('Codex resumes in its permission mode, and one not signed in ends its turn instead of working on', async ({
    page,
    request,
  }) => {
    await startAgent(page, 'codex')
    await write(page, 'hello codex')
    await expect(page.getByText('Codex heard: hello codex')).toBeVisible()
    const started = fakeCodexThreads().at(-1)

    // Its terminal and back: the thread resumes in today's mode.
    const resumes = fakeCodexResumes().length
    await page.getByTestId('mixing-session-mode-terminal').click()
    await expect(page.getByTestId('mixing-terminal')).toBeVisible()
    await page.getByTestId('mixing-session-mode-conversation').click()
    await expect(page.getByTestId('mixing-conversation')).toHaveAttribute(
      'data-connected',
      'true',
    )
    await expect.poll(() => fakeCodexResumes().length).toBe(resumes + 1)
    expect(fakeCodexResumes().at(-1)).toMatchObject({
      approvalPolicy: started?.approvalPolicy,
      sandbox: started?.sandbox,
    })

    // Not signed in: its words, the turn ends, and nothing keeps working.
    await closeAll(request)
    signOutFakeCodex(true)
    try {
      await startAgent(page, 'codex')
      await write(page, 'hello again')
      await expect(
        page.getByTestId('mixing-conversation-notice'),
      ).toContainText('Not signed in: run codex login')
      await expect(page.getByTestId('mixing-conversation-end')).toHaveText(
        "It couldn't start this turn",
      )
      await expect(page.getByTestId('mixing-conversation-working')).toHaveCount(
        0,
      )
      await write(page, 'and once more')
      await expect(page.getByTestId('mixing-conversation-end')).toHaveCount(2)
      await expect(page.getByTestId('mixing-conversation-working')).toHaveCount(
        0,
      )
    } finally {
      signOutFakeCodex(false)
    }
  })

  test('two switches at once start one program; a restart and a close together start none', async ({
    page,
    request,
  }) => {
    await startAgent(page, 'claude-code')
    const list = await request.get('/api/mixing/terminals')
    const [{ id }] = (await list.json()).data.terminals as { id: string }[]
    const before = fakeAgentCalls('claude').length

    // A double tap, or two administrators: one switch runs, the other waits its turn.
    const toTerminal = () =>
      request.post(`/api/mixing/terminals/${id}/mode`, {
        data: { mode: 'terminal' },
      })
    const switches = await Promise.all([toTerminal(), toTerminal()])
    for (const res of switches) {
      expect(res.status()).toBe(200)
      expect((await res.json()).data.mode).toBe('terminal')
    }
    await expect.poll(() => fakeAgentCalls('claude').length).toBe(before + 1)

    // Closed while it restarts: the new program never starts. A restart
    // lists its new session (a new createdAt) at once, then waits for the old
    // program to end: its grace, about 2 s, on macOS and Linux, only
    // taskkill's time on Windows. The close comes as soon as it is listed.
    const live = await request.post('/api/mixing/terminals', {
      data: { agent: 'claude-code' },
    })
    const other = (await live.json()).data.id as string
    await expect.poll(() => fakeAgentCalls('claude').length).toBe(before + 2)
    const createdAt = async () => {
      const res = await request.get('/api/mixing/terminals')
      const terminals = (await res.json()).data.terminals as {
        id: string
        createdAt: number
      }[]
      return terminals.find((t) => t.id === other)?.createdAt
    }
    const first = await createdAt()
    const restart = request.post(`/api/mixing/terminals/${other}/restart`)
    await expect.poll(createdAt, { intervals: [10] }).not.toBe(first)
    const close = await request.delete(`/api/mixing/terminals/${other}`)
    expect(close.status()).toBe(204)
    expect((await restart).status()).toBe(409)
    const after = await request.get('/api/mixing/terminals')
    const ids = (await after.json()).data.terminals.map(
      (t: { id: string }) => t.id,
    )
    expect(ids).not.toContain(other)
    // A closed conversation starts no agent again: longer than a restart takes.
    await page.waitForTimeout(2500)
    expect(fakeAgentCalls('claude').length).toBe(before + 2)
  })

  test('a message stays written until it has left, whatever shows meanwhile', async ({
    page,
  }) => {
    const input = page.getByTestId('mixing-conversation-input')
    const chats = page.getByTestId('mixing-terminal-sessions').getByRole('tab')
    const link = (id: string) => page.getByTestId(`sidebar-link-${id}`)
    const openView = (view: string) =>
      page.evaluate(
        (to) => history.pushState({}, '', to),
        `/mixing?view=${view}`,
      )
    const asksOnClosing = () =>
      page.evaluate(
        () =>
          !window.dispatchEvent(
            new Event('beforeunload', { cancelable: true }),
          ),
      )
    await startAgent(page, 'claude-code')
    await page.getByTestId('mixing-terminal-new').click()
    await page.getByTestId('mixing-terminal-new-codex').click()
    await expect(chats).toHaveCount(2)
    await chats.first().click()
    await input.fill('not sent yet')

    await test.step('while another chat, view or page shows', async () => {
      await chats.last().click()
      await expect(input).toHaveValue('')
      expect(await asksOnClosing()).toBe(true)
      await openView('console')
      await expect(input).toHaveCount(0)
      expect(await asksOnClosing()).toBe(true)
      await openView('agents')
      await expect(input).toHaveCount(1)
      await link('songs').click()
      await expect(page).toHaveURL(/\/songs/)
      expect(await asksOnClosing()).toBe(true)
      await link('mixing').click()
      await chats.first().click()
      await expect(input).toHaveValue('not sent yet')
      // Connected once: until then the box is off, also when the page is back.
      await expect(input).toBeEnabled()
    })
    await test.step('while its page, just back, connects again', async () => {
      await link('songs').click()
      await expect(page).toHaveURL(/\/songs/)
      const connect = await holdConnecting(page)
      await link('mixing').click()
      await expect(input).toHaveValue('not sent yet')
      await input.press('Enter')
      await expect(input).toHaveValue('not sent yet')
      const send = page.getByTestId('mixing-conversation-send')
      await expect(send).toBeDisabled()
      connect()
      await expect(send).toBeEnabled()
      await input.press('Enter')
      await expect(page.getByTestId('mixing-conversation-user')).toHaveText(
        'not sent yet',
      )
      await expect(input).toHaveValue('')
      expect(await asksOnClosing()).toBe(false)
    })
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('the conversation fits the screen, with 44px controls to write and send', async ({
      page,
    }) => {
      await startAgent(page, 'claude-code')
      const input = page.getByTestId('mixing-conversation-input')
      // The whole box shows above the app's bottom menu, with nothing to scroll.
      const toScroll = () =>
        input.evaluate((box) => {
          let page = box.parentElement
          while (page && getComputedStyle(page).overflowY !== 'auto') {
            page = page.parentElement
          }
          return page ? page.scrollHeight - page.clientHeight : null
        })
      await expect.poll(toScroll).toBe(0)
      await expect(input).toBeInViewport({ ratio: 1 })
      await input.tap()
      await input.fill('from the phone')
      const send = page.getByTestId('mixing-conversation-send')
      const box = await send.boundingBox()
      expect(box?.height).toBeGreaterThanOrEqual(44)
      await send.tap()
      await expect(page.getByText('from the phone').last()).toBeVisible()
      await expect(
        page.getByTestId('mixing-conversation-text').last(),
      ).toContainText('from the phone')
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      )
      expect(width).toBeLessThanOrEqual(390)

      // However long the chat, its end stays in view: a question is never missed.
      for (const said of ['one', 'two', 'three', 'four']) {
        await write(page, `${said}, and quite a few words after it`)
      }
      await write(page, 'ask first')
      const allow = page.getByTestId('mixing-conversation-allow')
      await expect(allow).toBeInViewport({ ratio: 1 })
      await expect.poll(toScroll).toBe(0)
      await page.goto('/songs')
      await page.goto('/mixing?view=agents')
      await expect(allow).toBeInViewport({ ratio: 1 })
    })

    test('a question behind the guides says so, and Answer or a start there opens the conversation', async ({
      page,
    }) => {
      const guides = mixingPane(page, 'guides')
      const openGuides = () => page.getByTestId('mixing-bar-pane-guides').tap()
      const notice = page.getByTestId('mixing-agent-waiting')
      const answer = page.getByTestId('mixing-agent-waiting-answer')
      const allow = page.getByTestId('mixing-conversation-allow')
      await startAgent(page, 'claude-code')
      await write(page, 'ask first')
      await expect(allow).toBeInViewport({ ratio: 1 })
      await expect(notice).toHaveCount(0)

      await openGuides()
      await expect(guides).toBeVisible()
      await answer.tap()
      await expect(guides).toBeHidden()
      await expect(allow).toBeInViewport({ ratio: 1 })
      await expect(notice).toHaveCount(0)

      // From another page too, with the guides left open here.
      await openGuides()
      await page.evaluate(() => history.pushState({}, '', '/songs'))
      await expect(page.getByTestId('mixing-page')).toBeHidden()
      // An answer pressed before the chat is connected again would be lost.
      const connect = await holdConnecting(page)
      await answer.tap()
      await expect(allow).toBeInViewport({ ratio: 1 })
      await expect(allow).toBeDisabled()
      connect()
      await allow.tap()
      await expect(page.getByText('Ran it.', { exact: true })).toBeVisible()

      // A review started from the guides shows its conversation, not the form again.
      await openGuides()
      await page.getByTestId('mixing-review-run').tap()
      await expect(guides).toBeHidden()
      await expect(page.getByTestId('mixing-conversation')).toBeVisible()
      await expect(
        page.getByTestId('mixing-terminal-sessions').getByRole('tab'),
      ).toHaveCount(2)
    })
  })
})
