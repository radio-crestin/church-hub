import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { setMixingPane } from './helpers/mixing-panes'
import { mixingTab, openMixingTab } from './helpers/mixing-tabs'
import { openAgent } from './helpers/open-agent'
import { startShell as startShellByApi } from './helpers/terminal-shell'

/**
 * Mixing › Agents (CH-282): a view of its own, with a terminal opened by
 * itself when none runs, and its tabs in the row right above it, where +
 * asks which kind to start (CH-413); nothing asks for a folder. Start
 * a shell, type in it, leave and come back to the same session, close it;
 * drop a file on it; on a phone, the key bar types what a phone's keyboard
 * can't. The socket itself is covered by
 * mixing-terminals.api.spec.ts.
 */

async function closeAll(request: APIRequestContext) {
  const list = (await (await request.get('/api/mixing/terminals')).json()).data
    .terminals as { id: string }[]
  for (const { id } of list) {
    await request.delete(`/api/mixing/terminals/${id}`)
  }
}

/** Whatever a terminal printed so far, read through a viewer of its own. */
async function printed(
  request: APIRequestContext,
  baseURL: string,
  id: string,
): Promise<string> {
  const res = await request.post(`/api/mixing/terminals/${id}/ticket`)
  const { ticket } = (await res.json()).data
  const socket = new WebSocket(
    `${baseURL.replace(/^http/, 'ws')}/ws/terminal?ticket=${ticket}`,
  )
  socket.binaryType = 'arraybuffer'
  const decoder = new TextDecoder()
  let output = ''
  return new Promise((resolve, reject) => {
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') {
        output += decoder.decode(new Uint8Array(event.data), { stream: true })
      }
    }
    socket.onerror = () => reject(new Error('The terminal socket failed'))
    // The replay comes at once after the hello.
    setTimeout(() => {
      socket.close()
      resolve(output)
    }, 500)
  })
}

/** What the page types into its terminal: the input it sends over /ws/terminal. */
function typedBy(page: Page): () => string {
  const typed: string[] = []
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/ws/terminal')) return
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const message = JSON.parse(payload) as { t: string; data?: string }
      if (message.t === 'input' && message.data) typed.push(message.data)
    })
  })
  return () => typed.join('')
}

async function startShell(page: Page): Promise<string> {
  await openAgent(page, 'shell')
  const terminal = page.getByTestId('mixing-terminal')
  await expect(terminal).toHaveAttribute('data-connected', 'true')
  await expect(terminal).toHaveAttribute('data-can-input', 'true')
  return (await terminal.getAttribute('data-terminal-id')) as string
}

test.describe('Mixing › Agents', () => {
  test.beforeEach(async ({ request }) => closeAll(request))
  test.afterEach(async ({ request }) => closeAll(request))

  test('starts a shell, types in it, comes back to it and closes it', async ({
    page,
    request,
    baseURL,
  }) => {
    const id = await startShell(page)
    await expect(page.getByTestId(`mixing-terminal-tab-${id}`)).toHaveAttribute(
      'data-running',
      'true',
    )
    // Started here, so it has the keyboard: no "Fit to this screen".
    await expect(page.getByTestId('mixing-terminal-fit')).toHaveCount(0)

    // Started here, so typing goes straight to the shell: no click first,
    // and no digit reaches Mixing's view keys (1-6).
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toMatch(/\$|#|%|>/)
    await page.keyboard.type('echo church-$((6*7))-hub')
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => printed(request, baseURL as string, id))
      .toContain('church-42-hub')
    await expect(page).toHaveURL(/view=agents/)

    // Find opens from the tabs' row and closes with Escape.
    await page.getByTestId('mixing-terminal-search-open').click()
    await expect(page.getByTestId('mixing-terminal-search')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mixing-terminal-search')).toHaveCount(0)

    // Away and back: the same session, still running.
    await openMixingTab(page, 'mixer')
    await expect(page.getByTestId('mixing-terminal')).toHaveCount(0)
    await openMixingTab(page, 'agents')
    const terminal = page.getByTestId('mixing-terminal')
    await expect(terminal).toHaveAttribute('data-terminal-id', id)
    await expect(terminal).toHaveAttribute('data-connected', 'true')

    // Closing a running one asks first.
    await page.getByTestId(`mixing-terminal-close-${id}`).click()
    await page
      .getByTestId('mixing-terminal-confirm-close')
      .getByRole('button', { name: /^(Close|Închide)$/ })
      .click()
    await expect(page.getByTestId(`mixing-terminal-tab-${id}`)).toHaveCount(0)
    await expect(page.getByTestId('mixing-terminals-empty')).toBeVisible()
  })

  test('opens one terminal by itself, the kind used last, and none again once it is closed', async ({
    page,
    request,
  }) => {
    installFakeAgent('claude')
    installFakeAgent('codex')
    try {
      await openAgent(page, 'codex')
      const tabs = page.getByTestId('mixing-terminal-sessions').getByRole('tab')
      await expect(tabs).toHaveText([/^Codex/])
      await expect(page.getByTestId('mixing-conversation-input')).toBeFocused()

      // One that runs is shown, never joined by another.
      await page.reload()
      await expect(tabs).toHaveText([/^Codex/])
      await expect(page.getByTestId('mixing-conversation')).toHaveAttribute(
        'data-connected',
        'true',
      )
      const running = async () =>
        (await (await request.get('/api/mixing/terminals')).json()).data
          .terminals.length
      expect(await running()).toBe(1)

      // The last one closed stays closed; the page offers a new one.
      await page.locator('[data-testid^="mixing-terminal-close-"]').click()
      await page
        .getByTestId('mixing-terminal-confirm-close')
        .getByRole('button', { name: /^(Close|Închide)$/ })
        .click()
      const empty = page.getByTestId('mixing-terminals-empty')
      await expect(empty).toBeVisible()
      await empty.getByRole('button').click()
      await expect(page.getByTestId('mixing-terminal-new-dialog')).toBeVisible()
      expect(await running()).toBe(0)
      await page.keyboard.press('Escape')

      const away = async () => {
        await page.getByTestId('sidebar-link-songs').click()
        await expect(page).toHaveURL(/\/songs/)
      }
      const back = () => page.getByTestId('sidebar-link-mixing').click()
      await test.step('back on the page, one started elsewhere meanwhile is shown, alone', async () => {
        await away()
        const id = await startShellByApi(request)
        let started = 0
        page.on('request', (sent) => {
          if (sent.method() !== 'POST') return
          if (new URL(sent.url()).pathname === '/api/mixing/terminals')
            started++
        })
        await back()
        await expect(page.getByTestId('mixing-terminal')).toHaveAttribute(
          'data-terminal-id',
          id,
        )
        await expect(page.getByTestId('mixing-terminal')).toHaveAttribute(
          'data-connected',
          'true',
        )
        expect(started).toBe(0)
        await away()
        await request.delete(`/api/mixing/terminals/${id}`)
      })
      await test.step('back on the page with none left, one opens again', async () => {
        await back()
        await expect(tabs).toHaveText([/^Codex/])
        expect(await running()).toBe(1)
      })
    } finally {
      removeFakeAgents()
    }
  })

  test('two screens opening Agents at the same moment share the one that opens', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    installFakeAgent('claude')
    const other = await browser.newPage({
      baseURL,
      storageState: test.info().project.use.storageState,
    })
    try {
      // The other screen asks for its agent, then this one's gets there first.
      const asked = Promise.withResolvers<void>()
      const opened = Promise.withResolvers<void>()
      await other.route(
        (url) => url.pathname === '/api/mixing/terminals',
        async (route) => {
          if (route.request().method() !== 'POST') return route.fallback()
          asked.resolve()
          await opened.promise
          await route.continue()
        },
      )
      const answered = other.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          new URL(res.url()).pathname === '/api/mixing/terminals',
      )
      await openAgent(other, 'claude-code')
      await asked.promise
      const tabs = '[data-testid="mixing-terminal-sessions"] [role="tab"]'
      await openAgent(page, 'claude-code')
      await expect(page.locator(tabs)).toHaveCount(1)
      opened.resolve()
      await answered

      await expect(other.locator(tabs).first()).toBeVisible()
      const { terminals } = (
        await (await request.get('/api/mixing/terminals')).json()
      ).data
      expect(terminals).toHaveLength(1)
    } finally {
      await other.close()
      removeFakeAgents()
    }
  })

  test('+ always asks which kind to start, and says how to install one that is missing', async ({
    page,
  }) => {
    removeFakeAgents()
    try {
      await openAgent(page, 'claude-code', 'terminal')
      const add = page.getByTestId('mixing-terminal-new')
      const tabs = page.getByTestId('mixing-terminal-sessions').getByRole('tab')
      const dialog = page.getByTestId('mixing-terminal-new-dialog')
      const kind = (id: string) =>
        dialog.getByTestId(`mixing-terminal-new-${id}`)
      // No agent is installed, so a shell opened by itself.
      await expect(tabs).toHaveText([/^Shell/])

      await add.click()
      await expect(dialog).toContainText('@anthropic-ai/claude-code')
      await expect(kind('claude-code')).toBeDisabled()
      await expect(kind('codex')).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(tabs).toHaveCount(1)

      // Installed since: the next + finds it, and it opens as a terminal, as last seen here.
      installFakeAgent('claude')
      await add.click()
      await kind('claude-code').click()
      await expect(dialog).toHaveCount(0)
      await expect(tabs).toHaveText([/^Shell/, /^Claude/])
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByTestId('mixing-terminal')).toBeVisible()

      // The kind used last changes nothing: + asks again, from the keyboard too.
      await add.click()
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      const mod = process.platform === 'darwin' ? 'Meta' : 'Control+Shift'
      await page.keyboard.press(`${mod}+t`)
      await kind('shell').click()
      await expect(tabs).toHaveText([/^Shell/, /^Claude/, /^Shell 2/])
    } finally {
      removeFakeAgents()
    }
  })

  test('beside the faders, with no agent installed, it says how to get one and opens no command line', async ({
    page,
    request,
  }) => {
    removeFakeAgents()
    try {
      await setAppLanguage(page, 'en')
      await page.goto('/mixing')
      await setMixingPane(page, 'agent', true)
      const none = page.getByTestId('mixing-terminals-no-agent')
      await expect(none).toContainText('No agent is on this computer yet')
      await none.getByRole('button').click()
      const dialog = page.getByTestId('mixing-terminal-new-dialog')
      await expect(dialog).toContainText('@anthropic-ai/claude-code')
      await expect(dialog).toContainText('codex')
      const list = await request.get('/api/mixing/terminals')
      expect((await list.json()).data.terminals).toEqual([])
    } finally {
      removeFakeAgents()
    }
  })

  test('the tabs switch with one press and from the keyboard, even out of a terminal, and the one beside takes over on close', async ({
    page,
    request,
  }) => {
    const ids: string[] = []
    for (let n = 0; n < 3; n++) ids.push(await startShellByApi(request))
    const [first, second, third] = ids
    await page.goto('/mixing?view=agents')
    const tab = (id: string) => page.getByTestId(`mixing-terminal-tab-${id}`)
    const terminal = page.getByTestId('mixing-terminal')
    const shows = async (id: string) => {
      await expect(terminal).toHaveAttribute('data-terminal-id', id)
      await expect(tab(id)).toHaveAttribute('aria-selected', 'true')
    }
    const typesInTerminal = () =>
      expect(terminal.locator('.xterm-helper-textarea')).toBeFocused()

    await tab(first).click()
    await shows(first)
    await typesInTerminal()

    // Out of the terminal, which takes every other key.
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${mod}+Shift+BracketRight`)
    await shows(second)
    await typesInTerminal()
    await page.keyboard.press(`${mod}+Shift+BracketLeft`)
    await shows(first)
    await typesInTerminal()

    // On the tabs, the arrows go around and the tabs keep the keyboard.
    await tab(first).focus()
    await page.keyboard.press('ArrowLeft')
    await shows(third)
    await expect(tab(third)).toBeFocused()
    await page.keyboard.press('Home')
    await shows(first)

    await page.keyboard.press('Delete')
    await page
      .getByTestId('mixing-terminal-confirm-close')
      .getByRole('button', { name: /^(Close|Închide)$/ })
      .click()
    await expect(tab(first)).toHaveCount(0)
    await shows(second)
    // The others still run.
    await expect(tab(second)).toHaveAttribute('data-running', 'true')
    await expect(tab(third)).toHaveAttribute('data-running', 'true')
  })

  test('the tabs, + and the Conversation / Terminal toggle sit right above the terminal, not in the top bar', async ({
    page,
  }) => {
    installFakeAgent('claude')
    try {
      await openAgent(page, 'claude-code')
      const bar = page.getByTestId('mixing-control-bar')
      const row = page.getByTestId('mixing-terminals-row')
      for (const id of [
        'mixing-terminal-sessions',
        'mixing-terminal-new',
        'mixing-session-mode-terminal',
      ]) {
        await expect(row.getByTestId(id)).toBeVisible()
        await expect(bar.getByTestId(id)).toHaveCount(0)
      }
      // All in one row, with the terminal right under it and to the bottom of the view.
      const rowBox = await row.boundingBox()
      const session = await page
        .getByTestId('mixing-conversation')
        .boundingBox()
      const view = await page
        .getByTestId('mixing-view-panel-agents')
        .boundingBox()
      if (!rowBox || !session || !view) throw new Error('not laid out')
      expect(rowBox.height).toBeLessThan(50)
      expect(session.y - (rowBox.y + rowBox.height)).toBeLessThan(2)
      expect(view.y + view.height - (session.y + session.height)).toBeLessThan(
        3,
      )
    } finally {
      removeFakeAgents()
    }
    await openMixingTab(page, 'mixer')
    await expect(page).not.toHaveURL(/view=/)
    // The number keys reach it too.
    await page.keyboard.press('2')
    await expect(page).toHaveURL(/view=agents/)
  })

  test('a file dropped on the terminal is saved in its session and its path typed in', async ({
    page,
    request,
    baseURL,
  }) => {
    const typed = typedBy(page)
    const id = await startShell(page)
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toMatch(/\$|#|%|>/)
    await page.keyboard.type('cat ')
    const drop = await page.evaluateHandle(() => {
      const data = new DataTransfer()
      data.items.add(
        new File(['hymn 42 notes'], "Psalm's notes.txt", {
          type: 'text/plain',
        }),
      )
      return data
    })
    const screen = page.getByTestId('mixing-terminal-screen')
    await screen.dispatchEvent('dragenter', { dataTransfer: drop })
    await expect(page.getByTestId('mixing-terminal-drop')).toBeVisible()
    await screen.dispatchEvent('drop', { dataTransfer: drop })
    await expect(page.getByTestId('mixing-terminal-drop')).toHaveCount(0)
    // The path is typed quoted for this computer's shell (it has a space and
    // a quote): PowerShell doubles the quote, POSIX closes and reopens. Read
    // from what the page sent, as a shell may wrap its echo of a long line.
    await expect
      .poll(typed)
      .toMatch(
        process.platform === 'win32'
          ? /'[^']*\\files\\Psalm''s notes\.txt' $/
          : /'[^']*\/files\/Psalm'\\''s notes\.txt' $/,
      )
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => printed(request, baseURL as string, id))
      .toContain('hymn 42 notes')

    // A second file of the same name is kept beside it, not over it.
    const res = await request.post(
      `/api/mixing/terminals/${id}/files?name=${encodeURIComponent("../Psalm's notes.txt")}`,
      {
        data: Buffer.from('second'),
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    )
    expect(res.status()).toBe(201)
    const { path } = (await res.json()).data
    expect(path).toMatch(/[\\/]files[\\/]Psalm's notes \(2\)\.txt$/)
  })

  test('the shell ending shows its exit and a restart', async ({ page }) => {
    await startShell(page)
    await page.getByTestId('mixing-terminal-screen').click()
    await page.keyboard.type('exit 3')
    await page.keyboard.press('Enter')
    const exit = page.getByTestId('mixing-terminal-exit')
    await expect(exit).toBeVisible({ timeout: 15_000 })
    await expect(exit).toContainText('3')
    await page.getByTestId('mixing-terminal-restart').click()
    await expect(exit).toHaveCount(0)
    await expect(page.getByTestId('mixing-terminal')).toHaveAttribute(
      'data-connected',
      'true',
    )
  })

  test("a program copies to this screen's clipboard, but can't read it back into the shell", async ({
    page,
    request,
    baseURL,
  }) => {
    // Two commands typed key by key into a terminal: slow on a busy machine.
    test.slow()
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: baseURL,
      })
    const typed = typedBy(page)
    const id = await startShell(page)
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toMatch(/\$|#|%|>/)
    // Each command in this computer's shell: PowerShell on Windows.
    const windows = process.platform === 'win32'
    const [esc, bel] = ['$([char]27)', '$([char]7)']
    // OSC 52 write: what the program copies lands on the clipboard.
    await page.keyboard.type(
      windows
        ? `[Console]::Write("${esc}]52;c;$([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('hymn-412')))${bel}")`
        : `printf '\\e]52;c;%s\\a' "$(printf hymn-412 | base64)"`,
    )
    await page.keyboard.press('Enter')
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe('hymn-412')
    // OSC 52 read: no answer reaches the shell (it would read the clipboard back).
    await page.keyboard.type(
      windows
        ? `[Console]::Write("${esc}]52;c;?${bel}"); Start-Sleep 3; $n=0; while ([Console]::KeyAvailable) { $null=[Console]::ReadKey($true); $n++ }; "osc[$n]"`
        : `printf '\\e]52;c;?\\a'; read -rs -t3 -d $'\\a' r; echo "osc[\${#r}]"`,
    )
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toContain('osc[0]')
    // Nor did the page type an answer (ESC ] 52 ; …) itself.
    expect(typed()).not.toContain('\u001b]52;')
  })

  test.describe('on a phone', () => {
    test.use({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })

    test('the key bar types what the keyboard has no key for, and the screen keeps its scrollback', async ({
      page,
    }) => {
      await startShell(page)
      const screen = page.getByTestId('mixing-terminal-screen')
      await expect(screen.locator('.xterm-rows')).toBeVisible()
      const keys = page.getByTestId('mixing-terminal-keys')
      await expect(keys).toBeVisible()
      for (const button of await keys.getByRole('button').all()) {
        const box = await button.boundingBox()
        expect(box?.height).toBeGreaterThanOrEqual(44)
        expect(box?.width).toBeGreaterThanOrEqual(44)
      }

      await screen.tap()
      await page.keyboard.type('echo phone-$((2*21))')
      await keys.getByRole('button', { name: 'Enter' }).tap()
      await expect(screen.locator('.xterm-rows')).toContainText('phone-42', {
        timeout: 15_000,
      })

      // Ctrl, then c: the shell drops the line being typed (whether it echoes
      // ^C is the shell's own: macOS's bash 3.2 doesn't).
      const ctrl = keys.getByRole('button', { name: 'Ctrl' })
      await page.keyboard.type('echo kept-$((1+1))')
      await ctrl.tap()
      await expect(ctrl).toHaveAttribute('aria-pressed', 'true')
      await page.keyboard.type('c')
      await expect(ctrl).toHaveAttribute('aria-pressed', 'false')
      await page.keyboard.type('echo dropped-$((2*20))')
      await keys.getByRole('button', { name: 'Enter' }).tap()
      const rows = screen.locator('.xterm-rows')
      await expect(rows).toContainText('dropped-40', { timeout: 15_000 })
      // Kept, the line would have run as "echo kept-2cecho dropped-40".
      await expect(rows).not.toContainText('kept-2')

      // Away and back through the views' row: the scrollback is still on screen.
      await mixingTab(page, 'mixer').tap()
      await mixingTab(page, 'agents').tap()
      await expect(
        page.getByTestId('mixing-terminal-screen').locator('.xterm-rows'),
      ).toContainText('phone-42')
    })

    test('with more tabs than fit, the one shown is in view and + stays beside them', async ({
      page,
      request,
    }) => {
      const ids: string[] = []
      for (let n = 0; n < 8; n++) ids.push(await startShellByApi(request))
      await page.goto('/mixing?view=agents')
      const tab = (id: string) => page.getByTestId(`mixing-terminal-tab-${id}`)
      await expect(tab(ids[7])).toBeInViewport({ ratio: 1 })
      await expect(tab(ids[0])).not.toBeInViewport()
      for (const id of [
        'mixing-terminal-new',
        `mixing-terminal-close-${ids[7]}`,
      ]) {
        const target = page.getByTestId(id)
        await expect(target).toBeInViewport({ ratio: 1 })
        const box = await target.boundingBox()
        expect(box?.height).toBeGreaterThanOrEqual(44)
        expect(box?.width).toBeGreaterThanOrEqual(44)
      }
      // The page itself never scrolls sideways.
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0)
    })
  })
})
