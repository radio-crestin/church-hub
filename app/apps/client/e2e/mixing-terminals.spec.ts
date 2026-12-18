import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Setup › Terminals (CH-282): start a shell, type in it, leave and come
 * back to the same session, close it; on a phone, the key bar types what
 * a phone's keyboard can't. The socket itself is covered by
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

async function startShell(page: Page): Promise<string> {
  await page.goto('/mixing?view=setup&section=terminals')
  const card = page.getByTestId('mixing-terminal-new-card')
  await expect(card).toBeVisible()
  await page.getByTestId('mixing-terminal-agent-shell').click()
  // A shell has no permission mode.
  await expect(page.getByTestId('mixing-terminal-mode')).toHaveCount(0)
  await page.getByTestId('mixing-terminal-start').click()
  const terminal = page.getByTestId('mixing-terminal')
  await expect(terminal).toHaveAttribute('data-connected', 'true')
  await expect(terminal).toHaveAttribute('data-can-input', 'true')
  return (await terminal.getAttribute('data-terminal-id')) as string
}

test.describe('Setup › Terminals', () => {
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
    // and no digit reaches Mixing's view keys (1-7).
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
    await expect(page).toHaveURL(/view=setup/)

    // Find opens from the status bar and closes with Escape.
    await page.getByTestId('mixing-terminal-search-open').click()
    await expect(page.getByTestId('mixing-terminal-search')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mixing-terminal-search')).toHaveCount(0)

    // Away and back: the same session, still running.
    await page.getByTestId('mixing-setup-section-playbooks').click()
    await expect(page.getByTestId('mixing-terminal')).toHaveCount(0)
    await page.getByTestId('mixing-setup-section-terminals').click()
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
    await expect(page.getByTestId('mixing-terminal-new-card')).toBeVisible()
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
    const id = await startShell(page)
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toMatch(/\$|#|%|>/)
    // OSC 52 write: what the program copies lands on the clipboard.
    await page.keyboard.type(
      `printf '\\e]52;c;%s\\a' "$(printf hymn-412 | base64)"`,
    )
    await page.keyboard.press('Enter')
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe('hymn-412')
    // OSC 52 read: no answer reaches the shell (it would read the clipboard back).
    await page.keyboard.type(
      `printf '\\e]52;c;?\\a'; read -rs -t3 -d $'\\a' r; echo "osc[\${#r}]"`,
    )
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => printed(request, baseURL as string, id), {
        timeout: 15_000,
      })
      .toContain('osc[0]')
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

      // Ctrl, then c: the shell drops the line being typed.
      await page.keyboard.type('sleep 30')
      await keys.getByRole('button', { name: 'Ctrl' }).tap()
      await expect(keys.getByRole('button', { name: 'Ctrl' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await page.keyboard.type('c')
      await expect(screen.locator('.xterm-rows')).toContainText('^C')

      // Away and back (a phone's Setup shows one section, with a way back
      // to the list): the scrollback is still on screen.
      await page.getByTestId('mixing-setup-back').tap()
      await page.getByTestId('mixing-setup-section-terminals').tap()
      await expect(
        page.getByTestId('mixing-terminal-screen').locator('.xterm-rows'),
      ).toContainText('phone-42')
    })
  })
})
