import {
  type APIRequestContext,
  expect,
  type Page,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * What a person sees of AI agents in Mixing (CH-281): Settings › Mixing's
 * setup snippets and the analysis opt-in, a page an agent shows
 * (sandboxed, live only while on screen), and map mode, where an agent's
 * proposal is outlined on the strip and written only once the person
 * applies it.
 */

/** A request context that calls the tools as an agent on this computer would. */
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

async function level(request: APIRequestContext, channel: number) {
  const res = await request.get('/api/mixing/state')
  return (await res.json()).data.channels[channel - 1].level as number
}

/** Moves focus to another window, or back. */
async function setFocused(page: Page, focused: boolean) {
  await page.evaluate((hasFocus) => {
    document.hasFocus = () => hasFocus
    window.dispatchEvent(new Event(hasFocus ? 'focus' : 'blur'))
  }, focused)
}

/**
 * A live page that counts the level frames it hears, and tries what its
 * sandbox forbids: the network (fetch) and the app around it.
 */
const LIVE_PAGE = `
<p id="frames">0</p>
<p id="network">trying</p>
<p id="parent">trying</p>
<p id="read">trying</p>
<script>
  let frames = 0
  churchHub.on('levels', () => {
    frames += 1
    document.getElementById('frames').textContent = String(frames)
  })
  fetch('/api/mixing/state').then(
    () => { document.getElementById('network').textContent = 'reached' },
    () => { document.getElementById('network').textContent = 'blocked' },
  )
  try {
    document.getElementById('parent').textContent = window.parent.document.title === undefined ? 'isolated' : 'reached'
  } catch {
    document.getElementById('parent').textContent = 'isolated'
  }
  churchHub.read('status').then(
    (status) => { document.getElementById('read').textContent = status.state },
    (error) => { document.getElementById('read').textContent = 'failed: ' + error },
  )
</script>`

/**
 * A page that skips churchHub.read and posts its own read requests to the
 * app, with paths the browser folds into the agent connection (which holds
 * the agent token): each must be refused, while a plain mixing read answers.
 */
const PROBE_PAGE = `
<ul id="probes"></ul>
<script>
  const paths = {
    dot: '/api/mixing/./agents/connection',
    encoded: '/api/mixing/%2e/agents/connection',
    back: '/api/mixing/state/../agents/connection',
    mcp: '/api/mixing/./mcp',
    state: '/api/mixing/state',
  }
  const ids = Object.keys(paths)
  window.addEventListener('message', (event) => {
    const m = event.data
    if (!m || m.type !== 'church-hub-host' || m.action !== 'read-result') return
    if (!ids.includes(m.id)) return
    const li = document.createElement('li')
    li.id = m.id
    li.textContent = m.error ? 'refused' : 'answered'
    document.getElementById('probes').appendChild(li)
  })
  for (const id of ids) {
    parent.postMessage({ type: 'church-hub-page', action: 'read', id, path: paths[id] }, '*')
  }
</script>`

const frames = async (page: Page) =>
  Number(
    await page
      .frameLocator('[data-testid="mixing-page-frame"]')
      .locator('#frames')
      .textContent(),
  )

test.describe('Mixing: AI agents in the app', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('Settings › Mixing gives each agent its setup snippet, and an agent never turns on installs a person turned off', async ({
    page,
    request,
  }) => {
    const agent = await asAgent(request)
    // On is the default; an earlier run may have left it off.
    await tool(request, 'app_python_settings', { allowed: true })
    try {
      await page.goto('/settings/mixing/agents')
      const { token } = (
        await (await request.get('/api/mixing/agents/connection')).json()
      ).data
      await page.getByTestId('mixing-agent-claude-code-by-hand').click()
      const claudeCode = page.getByTestId('mixing-agent-claude-code-snippet')
      await expect(claudeCode).toContainText('claude mcp add --transport http')
      await expect(claudeCode).toContainText('/api/mixing/mcp')
      // The token never shows in full.
      await expect(claudeCode).not.toContainText(token)
      // Claude Desktop is set up by hand only: Copy is on its row.
      await expect(
        page.getByTestId('mixing-agent-claude-desktop-copy-setup'),
      ).toBeVisible()
      await page.getByTestId('mixing-agent-claude-desktop-by-hand').click()
      await expect(
        page.getByTestId('mixing-agent-claude-desktop-snippet'),
      ).toContainText('"mcpServers"')
      await page.getByTestId('mixing-agent-codex-by-hand').click()
      await expect(
        page.getByTestId('mixing-agent-codex-snippet'),
      ).toContainText('[mcp_servers.church-hub]')

      await page.goto('/settings/mixing/analysis')
      // A person turns installs off: nothing installs, and an agent can't turn them on.
      const allow = page.getByTestId('mixing-analysis-allow')
      await expect(allow).toBeChecked()
      await expect(
        page.getByTestId('mixing-analysis-python-install'),
      ).toBeEnabled()
      await allow.click()
      await expect(allow).not.toBeChecked()
      await expect(
        page.getByTestId('mixing-analysis-python-install'),
      ).toBeDisabled()
      const refused = await agent.post(
        '/api/mixing/tools/app_python_settings',
        {
          data: { allowed: true },
        },
      )
      expect(refused.status()).toBe(403)
      expect(await refused.text()).toContain(
        'Only an administrator can allow installs',
      )
      const install = await agent.post('/api/mixing/tools/python_install', {
        data: { packages: ['madmom'], use: 'beat tracking' },
      })
      expect(install.ok()).toBe(false)

      // The person turns them on again.
      await allow.click()
      await expect(allow).toBeChecked()
    } finally {
      await tool(request, 'app_python_settings', { allowed: true })
      await agent.dispose()
    }
  })

  test('a page an agent shows renders sandboxed, and hears the levels only while on screen', async ({
    page,
    request,
  }) => {
    const agent = await asAgent(request)
    try {
      const shown = await tool<{ id: string }>(agent, 'page_show', {
        title: 'Level frames',
        html: LIVE_PAGE,
      })
      await tool(agent, 'page_live_start', {
        id: shown.id,
        sources: ['levels'],
      })

      await page.goto('/mixing')
      await setFocused(page, true)
      await openAgentSection(page, 'pages')
      await page.getByTestId(`mixing-page-row-${shown.id}`).click()

      const iframe = page.getByTestId('mixing-page-frame')
      // Scripts run, but with no same-origin: an opaque origin, no app around it.
      await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts')
      const inside = page.frameLocator('[data-testid="mixing-page-frame"]')
      await expect(inside.locator('#network')).toHaveText('blocked')
      await expect(inside.locator('#parent')).toHaveText('isolated')
      // The app's own read API answers through the bridge.
      await expect(inside.locator('#read')).toHaveText('connected')

      // Live: the level frames arrive while the page is on screen…
      await expect.poll(() => frames(page)).toBeGreaterThan(5)
      // …and stop while the window is in the background.
      await setFocused(page, false)
      await page.waitForTimeout(300)
      const paused = await frames(page)
      // Nothing may come: twenty frames' time.
      await page.waitForTimeout(1000)
      expect(await frames(page)).toBe(paused)
      await setFocused(page, true)
      await expect.poll(() => frames(page)).toBeGreaterThan(paused + 5)

      // Stopped by the agent: no more frames even on screen.
      await tool(agent, 'page_live_stop', { id: shown.id })
      await page.waitForTimeout(300)
      const stopped = await frames(page)
      // Nothing may come: twenty frames' time.
      await page.waitForTimeout(1000)
      expect(await frames(page)).toBe(stopped)

      await page.getByTestId('mixing-page-delete').click()
      await expect(page.getByTestId(`mixing-page-row-${shown.id}`)).toHaveCount(
        0,
      )
    } finally {
      await agent.dispose()
    }
  })

  test("a page can't read the agent connection, however it spells the path", async ({
    page,
    request,
  }) => {
    const agent = await asAgent(request)
    try {
      const shown = await tool<{ id: string }>(agent, 'page_show', {
        title: 'Path probes',
        html: PROBE_PAGE,
      })
      await page.goto('/mixing')
      await openAgentSection(page, 'pages')
      await page.getByTestId(`mixing-page-row-${shown.id}`).click()

      const inside = page.frameLocator('[data-testid="mixing-page-frame"]')
      for (const id of ['dot', 'encoded', 'back', 'mcp']) {
        await expect(inside.locator(`#${id}`), id).toHaveText('refused')
      }
      await expect(inside.locator('#state')).toHaveText('answered')

      await page.getByTestId('mixing-page-delete').click()
      await expect(page.getByTestId(`mixing-page-row-${shown.id}`)).toHaveCount(
        0,
      )
    } finally {
      await agent.dispose()
    }
  })

  test('a proposal made while the page still reads the first time is shown too', async ({
    page,
    request,
  }) => {
    const agent = await asAgent(request)
    try {
      await tool(request, 'map_clear', {})
      // The page's first answer is from before the proposal, and comes after it.
      let release = () => {}
      const proposed = new Promise<void>((resolve) => {
        release = resolve
      })
      let reads = 0
      await page.route('**/api/mixing/tools/map_status', async (route) => {
        reads++
        if (reads > 1) return route.continue()
        const before = await route.fetch()
        await proposed
        await route.fulfill({ response: before })
      })
      const socket = page.waitForEvent('websocket')
      await page.goto('/mixing?view=mixer')
      await (await socket).waitForEvent('framereceived')
      await expect.poll(() => reads).toBe(1)

      const pinged = (await socket).waitForEvent('framereceived', {
        predicate: ({ payload }) => String(payload).includes('"what":"map"'),
      })
      await tool(agent, 'map_highlight', {
        reason: 'Bring the lead vocal up',
        changes: [{ target: 'channel:13', param: 'level', value: -6 }],
      })
      await pinged
      release()
      await expect(page.getByTestId('mixing-map-bar')).toContainText(
        'Bring the lead vocal up',
      )
    } finally {
      await tool(request, 'map_clear', {})
      await agent.dispose()
    }
  })

  test('map mode outlines what an agent proposes, and writes it as the agent only once applied', async ({
    page,
    request,
  }) => {
    const agent = await asAgent(request)
    try {
      // A try that failed leaves its highlight on the server.
      await tool(request, 'map_clear', {})
      await tool(request, 'osc_set_parameter', {
        changes: [{ target: 'channel:13', param: 'level', value: -10 }],
      })
      await page.goto('/mixing?view=mixer')
      const strip = page.getByTestId('mixing-strip-ch/13')
      await expect(strip).toHaveAttribute('data-mapped', 'false')

      await tool(agent, 'map_highlight', {
        reason: 'Bring the lead vocal up',
        changes: [{ target: 'channel:13', param: 'level', value: -6 }],
      })
      const bar = page.getByTestId('mixing-map-bar')
      await expect(bar).toContainText('Claude Code')
      await expect(bar).toContainText('Bring the lead vocal up')
      await expect(strip).toHaveAttribute('data-mapped', 'true')
      // Nothing is written before the person applies it.
      expect(await level(request, 13)).toBe(-10)

      // The person set ch 13 by hand, which holds it from agents; applying
      // the proposal is their own choice, so it is written all the same.
      await page.getByTestId('mixing-map-apply').click()
      await expect.poll(() => level(request, 13)).toBe(-6)
      await expect(page.getByTestId('mixing-map-skipped')).toHaveCount(0)
      await expect(strip).toHaveAttribute('data-mapped', 'false')
      const { highlight } = await tool<{ highlight: { status: string } }>(
        agent,
        'map_status',
        {},
      )
      expect(highlight.status).toBe('applied')
      const log = await (
        await request.get('/api/mixing/changes?limit=1')
      ).json()
      expect(log.data.changes[0]).toMatchObject({
        source: 'ai',
        agent: 'Claude Code',
      })

      // Dismissed: nothing changes.
      await tool(agent, 'map_highlight', {
        reason: 'Mute the lead vocal',
        controls: [{ target: 'channel:13', param: 'on' }],
      })
      await expect(strip).toHaveAttribute('data-mapped', 'true')
      await page.getByTestId('mixing-map-close').click()
      await expect(bar).toHaveCount(0)
      await expect(strip).toHaveAttribute('data-mapped', 'false')
      expect(await level(request, 13)).toBe(-6)
    } finally {
      await agent.dispose()
    }
  })
})
