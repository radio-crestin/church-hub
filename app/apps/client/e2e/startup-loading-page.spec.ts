import { expect, type Page, test } from '@playwright/test'

import { pinShellServerPort } from './helpers/desktop-shell-port'

/**
 * The desktop window opens at once and its loading page follows the local
 * server's start; on a failure it gives the reason with a way forward. The
 * page runs only inside the desktop shell, so the shell's commands are
 * stubbed and /health is scripted.
 */

interface ScriptedHealth {
  phase?: string
  ready?: boolean
  error?: { phase: string; message: string } | null
}

/** Makes the page believe it runs in the desktop shell. */
async function stubDesktopShell(page: Page, { serverStopped = false } = {}) {
  await pinShellServerPort(page)
  await page.addInitScript((stopped) => {
    const calls: string[] = []
    const state = { serverStopped: stopped }
    Object.assign(window, {
      __shellCalls: calls,
      __shellState: state,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: {} },
        transformCallback: () => 0,
        invoke: async (command: string) => {
          calls.push(command)
          if (command === 'get_server_config') {
            return {
              serverPort: Number(window.location.port),
              serverStopped: state.serverStopped,
            }
          }
          if (command === 'restart_server') {
            state.serverStopped = false
            return null
          }
          return null
        },
      },
    })
  }, serverStopped)
}

/** Answers /health with whatever `next` holds; `null` lets the real server answer. */
async function scriptHealth(page: Page) {
  const script: { next: ScriptedHealth | 'refused' | null } = { next: null }
  await page.route('**/health', async (route) => {
    const next = script.next
    if (next === null) return route.continue()
    if (next === 'refused') return route.abort('connectionrefused')
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ ready: false, error: null, ...next }),
    })
  })
  return script
}

const loadingMessage = (page: Page) => page.locator('#loading-message')

test('the start-up loading page: a failed step says why and offers a retry; a stopped server is offered a restart at once', async ({
  page,
  context,
}) => {
  await test.step('a failed step says why and offers a retry', async () => {
    await stubDesktopShell(page)
    const health = await scriptHealth(page)
    health.next = {
      phase: 'failed',
      error: { phase: 'migrating', message: 'migration 0042 failed' },
    }
    await page.goto('/')

    await expect(loadingMessage(page)).toHaveText('Church Hub couldn’t start')
    await expect(page.locator('#loading-detail')).toHaveText(
      'migration 0042 failed',
    )
    const retry = page.locator('#loading-retry')
    await expect(retry).toHaveText('Try again')

    health.next = null
    await retry.click()
    await expect(page.locator('#loading-screen')).toHaveCount(0)
  })

  await test.step('a stopped server is offered a restart at once', async () => {
    const stopped = await context.newPage()
    // The app the first page loaded kept the saved language here: English again.
    await stopped.addInitScript(() =>
      localStorage.setItem('church-hub-language', 'en'),
    )
    await stubDesktopShell(stopped, { serverStopped: true })
    const health = await scriptHealth(stopped)
    health.next = 'refused'
    await stopped.goto('/')

    await expect(loadingMessage(stopped)).toHaveText(
      "Church Hub's local server stopped",
      { timeout: 5000 },
    )
    const restart = stopped.locator('#loading-retry')
    await expect(restart).toHaveText('Restart the server')

    health.next = null
    await restart.click()
    await expect(stopped.locator('#loading-screen')).toHaveCount(0)
    const calls = await stopped.evaluate(
      () => (window as unknown as { __shellCalls: string[] }).__shellCalls,
    )
    expect(calls).toContain('restart_server')
  })
})
