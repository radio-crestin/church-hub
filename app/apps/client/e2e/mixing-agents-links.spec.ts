import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'
import { openAgent } from './helpers/open-agent'

/**
 * Mixing › Agents in the desktop app (CH-413): its window is on
 * `http://tauri.localhost`, which no browser opens, while the server answers
 * on its own port. An address an agent gives, and a link the person clicks,
 * open in a normal browser; one that leads to no page (a file, a relative
 * path) is text: as a link it would be the window's own address.
 */

const WINDOW = 'http://tauri.localhost'
const AGENTS = '/mixing?view=agents'

/** What agents write: the window's address three ways, a page's path, two files, a relative path, a site. */
const WORDS = [
  `Open [the agents](${WINDOW}${AGENTS})`,
  `or ${WINDOW}${AGENTS}`,
  `or \`${WINDOW}${AGENTS}\``,
  `or [this page](${AGENTS})`,
  'see [the notes](C:\\Church\\notes.md)',
  'and [the log](/home/church/sound.log)',
  'and [here](?view=agents)',
  'and [the site](https://example.com/help)',
].join(' ')

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** The page as the desktop app's window has it: at tauri.localhost, its server on `port`. */
async function inDesktopWindow(page: Page, baseURL: string) {
  await page.context().grantPermissions(['local-network-access'])
  await page.route(`${WINDOW}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url())
    const response = await route.fetch({
      url: `${baseURL}${pathname}${search}`,
    })
    await route.fulfill({ response })
  })
  // Signed in as the window keeps it: with other accounts on the server it would ask which one.
  const cookies = await page.context().cookies(baseURL)
  const token = cookies.find(({ name }) => name === 'user_auth')?.value ?? ''
  await page.addInitScript(
    (value) => localStorage.setItem('church-hub-user-auth', value),
    token,
  )
  const config = { serverPort: Number(new URL(baseURL).port) }
  await fakeDesktopShell(page, { answers: { get_server_config: config } })
  await page.addInitScript((serverConfig) => {
    Object.assign(window, { __serverConfig: serverConfig })
  }, config)
}

/** Each address opens Mixing › Agents in a browser without the desktop shell. */
async function opensInBrowser(page: Page, address: string) {
  const browser = await page.context().browser()?.newContext()
  if (!browser) throw new Error('No browser to open the address in')
  try {
    const tab = await browser.newPage()
    await tab.goto(address)
    await expect(tab.getByTestId('mixing-terminals-row')).toBeVisible({
      timeout: 20_000,
    })
  } finally {
    await browser.close()
  }
}

const hrefs = (links: Locator) =>
  links.evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))

test.describe('Mixing › Agents: addresses in the desktop app', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(() => {
    removeFakeAgents()
    installFakeAgent('claude')
    installFakeAgent('codex')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    removeFakeAgents()
  })

  test.beforeEach(async ({ page, request, baseURL }) => {
    await closeAll(request)
    await setAppLanguage(page, 'en')
    await inDesktopWindow(page, baseURL as string)
  })

  for (const agent of ['claude-code', 'codex'] as const) {
    test(`${agent}: its links open in a browser, a file is text`, async ({
      page,
      baseURL,
    }) => {
      await openAgent(page, agent, 'conversation', WINDOW)
      const conversation = page.getByTestId('mixing-conversation')
      // Every file of the page goes through the test: its first opening is slow.
      await expect(conversation).toHaveAttribute('data-can-input', 'true', {
        timeout: 20_000,
      })
      await page.getByTestId('mixing-conversation-input').fill(WORDS)
      await page.getByTestId('mixing-conversation-send').click()

      const reply = page.getByTestId('mixing-conversation-text').last()
      await expect(reply).toContainText('the site')
      const app = `http://localhost:${new URL(baseURL as string).port}${AGENTS}`
      expect(await hrefs(reply.locator('a'))).toEqual([
        app,
        app,
        app,
        'https://example.com/help',
      ])
      await expect(reply.locator('code')).toHaveText(app)
      await expect(reply).toContainText('the notes (C:\\Church\\notes.md)')
      await expect(reply).toContainText('the log (/home/church/sound.log)')
      await expect(reply).toContainText('here (?view=agents)')
      await expect(reply).not.toContainText('tauri.localhost')
      await opensInBrowser(page, app)
    })
  }

  test("a shell: the window's address it prints opens in a browser", async ({
    page,
    baseURL,
  }) => {
    // A shell opens by itself where no agent is installed.
    removeFakeAgents()
    await openAgent(page, 'shell', 'terminal', WINDOW)
    const screen = page.locator('.xterm-screen')
    await expect(screen).toBeVisible({ timeout: 20_000 })
    // What is typed before the page takes input is lost.
    await expect(page.getByTestId('mixing-terminal')).toHaveAttribute(
      'data-can-input',
      'true',
      { timeout: 20_000 },
    )
    // The pointer rests where the address will come: xterm looked there before
    // it came, as it does wherever a shell is slow to answer.
    const first = { x: 60, y: 8 }
    await screen.hover({ position: first })
    await page.locator('.xterm-helper-textarea').focus()
    await page.keyboard.type(`clear; echo ${WINDOW}${AGENTS}`)
    await page.keyboard.press('Enter')
    const app = `http://localhost:${new URL(baseURL as string).port}${AGENTS}`
    // The address is the screen's first line once the shell has cleared it.
    await expect(async () => {
      await screen.click({ position: first })
      const opened = (await shellCalls(page)).filter((call) =>
        /^plugin:(shell\|open|opener\|open_url)$/.test(call.command),
      )
      expect(JSON.stringify(opened.at(-1)?.args)).toContain(app)
    }).toPass()
    await opensInBrowser(page, app)
  })
})
