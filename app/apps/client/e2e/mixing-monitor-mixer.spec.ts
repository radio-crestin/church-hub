import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { runTool } from './helpers/mixing-tool'
import { createUser, loginToken } from './helpers/mixing-user'

/**
 * Monitor audio finds its mixer (CH-425): the only one that answers (an XR18
 * emulator) is connected by itself, several are picked on the page, and none
 * gives one button to where a mixer is added. Whoever may not set up Mixing
 * is told whom to ask. A sound card that won't open is said as such.
 */

test.describe.configure({ mode: 'serial' })

const emulators: Xr18Emulator[] = []
let savedIds: string[] = []

const status = async (request: APIRequestContext) =>
  (await (await request.get('/api/mixing/status')).json()).data as {
    state: string
    console: { port: number } | null
  }

async function forgetConsoles(request: APIRequestContext) {
  await request.post('/api/mixing/disconnect')
  const { consoles } = (
    await (await request.get('/api/mixing/consoles')).json()
  ).data as { consoles: { id: string }[] }
  for (const { id } of consoles)
    await request.delete(`/api/mixing/consoles/${id}`)
}

/** Opens the page; asked of the whole network, nobody answers: the test never meets a real mixer. */
async function openMonitor(page: Page) {
  await setAppLanguage(page, 'en')
  await page.route('**/api/mixing/discover', (route) =>
    route.request().postDataJSON()?.host
      ? route.continue()
      : route.fulfill({ json: { data: [] } }),
  )
  await page.goto('/mixing/monitor')
}

/** Saves the emulators in Church Hub without choosing one. */
async function saveMixers(request: APIRequestContext, names: string[]) {
  await forgetConsoles(request)
  savedIds = []
  for (const [index, name] of names.entries()) {
    const res = await request.post('/api/mixing/consoles', {
      data: {
        kind: 'xair',
        host: '127.0.0.1',
        port: emulators[index]?.port,
        name,
      },
    })
    expect(res.ok(), await res.text()).toBe(true)
    savedIds.push((await res.json()).data.id)
  }
}

test.describe('Mixing: Monitor audio finds its mixer', () => {
  test.beforeAll(async () => {
    for (let i = 0; i < 2; i++)
      emulators.push(await startXr18Emulator({ ip: '127.0.0.1', port: 0 }))
  })

  test.afterAll(async ({ request }) => {
    await forgetConsoles(request)
    await Promise.all(emulators.map((emulator) => emulator.close()))
  })

  test('the only mixer that answers is connected by itself, its mixes shown', async ({
    page,
    request,
  }) => {
    await saveMixers(request, ['Hall XR18'])
    expect((await status(request)).state).toBe('disconnected')
    await openMonitor(page)
    // The search takes 1.5 s, longer while the server has just started.
    await expect(page.getByTestId('monitor-mix-main')).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByTestId('monitor-mixer')).toHaveText('From Hall XR18')
    expect(await status(request)).toMatchObject({
      state: 'connected',
      console: { port: emulators[0]?.port },
    })
  })

  test('several mixers are picked on the page, and changed there', async ({
    page,
    request,
  }) => {
    await saveMixers(request, ['Hall XR18', 'Youth XR18'])
    await openMonitor(page)
    const choose = page.getByTestId('monitor-choose-mixer')
    await expect(choose).toContainText('Which mixer do you want to hear?')
    await expect(choose.getByRole('button')).toHaveCount(2)
    expect((await status(request)).state).toBe('disconnected')
    await choose.getByRole('button', { name: 'Connect Youth XR18' }).click()
    await expect(page.getByTestId('monitor-mix-main')).toBeVisible()
    const line = page.getByTestId('monitor-mixer')
    await expect(line).toContainText('From Youth XR18')
    expect((await status(request)).console?.port).toBe(emulators[1]?.port)

    await page.getByTestId('monitor-change-mixer').click()
    await line.getByRole('button', { name: 'Connect Hall XR18' }).click()
    await expect(line).toContainText('From Hall XR18')
    expect((await status(request)).console?.port).toBe(emulators[0]?.port)
  })

  test('disconnected on purpose while the page is open, it stays disconnected until a tap', async ({
    page,
    request,
  }) => {
    await saveMixers(request, ['Hall XR18'])
    await openMonitor(page)
    await expect(page.getByTestId('monitor-mix-main')).toBeVisible({
      timeout: 15_000,
    })
    await request.post('/api/mixing/disconnect')
    // The page has searched again and found it: that is when it used to connect it back.
    const connect = page.getByRole('button', { name: 'Connect Hall XR18' })
    await expect(connect).toBeVisible({ timeout: 15_000 })
    expect((await status(request)).state).toBe('disconnected')
    await connect.click()
    await expect(page.getByTestId('monitor-mix-main')).toBeVisible()
  })

  test('the chosen mixer silent: another that answers is offered, never connected by itself', async ({
    page,
    request,
  }) => {
    await saveMixers(request, ['Hall XR18'])
    // Nobody answers there, as after the router gave the mixer a new address.
    const old = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: 9 },
    })
    expect(old.ok(), await old.text()).toBe(true)
    expect((await status(request)).state).toBe('reconnecting')
    await openMonitor(page)
    const found = page.getByTestId('monitor-choose-mixer')
    await expect(found).toContainText('Hall XR18', { timeout: 15_000 })
    await expect(page.getByTestId('monitor-now')).toHaveCount(0)
    expect((await status(request)).state).toBe('reconnecting')
    await found.getByRole('button', { name: 'Connect Hall XR18' }).click()
    await expect(page.getByTestId('monitor-mix-main')).toBeVisible()

    // With no other answering, what to do is still there.
    await forgetConsoles(request)
    await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: 9 },
    })
    await openMonitor(page)
    await expect(page.getByTestId('monitor-search-again')).toBeVisible({
      timeout: 15_000,
    })
    await page.getByTestId('monitor-add-mixer').click()
    await expect(page.getByTestId('add-mixer-window')).toBeInViewport()
  })

  test('no mixer: it says so, and one button opens where one is added', async ({
    page,
    request,
  }) => {
    await forgetConsoles(request)
    await openMonitor(page)
    const empty = page.getByTestId('monitor-no-mixer')
    await expect(empty).toContainText('No mixer found')
    await expect(page.locator('body')).not.toContainText('Settings ›')
    await page.getByTestId('monitor-add-mixer').click()
    await expect(page.getByTestId('add-mixer-window')).toBeInViewport()

    // Closed, Monitor audio is still there under it.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('add-mixer-window')).toHaveCount(0)
    await expect(page.getByTestId('monitor-modal')).toBeVisible()
  })

  test('without the right to set up Mixing, it says whom to ask, in Romanian too', async ({
    browser,
    request,
    baseURL,
  }) => {
    await saveMixers(request, ['Hall XR18'])
    const userId = await createUser(request, ['mixing.view'])
    const token = await loginToken(baseURL as string, userId)
    // Whoever has no say in the church's settings reads the app in their device's language.
    const context = await browser.newContext({
      locale: 'ro-RO',
      storageState: { cookies: [], origins: [] },
    })
    await context.addCookies([
      { name: 'user_auth', value: token, url: baseURL as string },
    ])
    const page = await context.newPage()
    await openMonitor(page)
    const empty = page.getByTestId('monitor-no-mixer')
    await expect(empty).toContainText('Niciun mixer conectat')
    await expect(empty).toContainText(
      'Roagă persoana care se ocupă de sunet să conecteze mixerul.',
    )
    await expect(empty.getByRole('button')).toHaveCount(0)
    expect((await status(request)).state).toBe('disconnected')

    // The Mixer page asks them which mixer only while there is one to open; one that is on opens by itself.
    await runTool(request, 'broadcast_enable', { enabled: false })
    await page.goto('/mixing?view=mixer')
    const gate = page.getByTestId('mixing-no-console')
    await expect(gate.getByTestId('mixing-no-console-virtual')).toBeVisible()
    await expect(gate).toContainText('Ce mixer folosești?')
    const { data: mixers } = (await (
      await request.get('/api/mixing/mixers')
    ).json()) as { data: { kind: string; id: string }[] }
    const removed: string[] = []
    try {
      for (const { kind, id } of mixers) {
        if (kind !== 'virtual') continue
        const { groupId } = await runTool<{ groupId: string }>(
          request,
          'device_remove',
          { deviceId: id },
        )
        removed.push(groupId)
      }
      await expect(gate).toContainText('Niciun mixer conectat')
      await expect(gate).not.toContainText('Ce mixer folosești?')
      await expect(gate.getByRole('button')).toHaveCount(0)
    } finally {
      for (const groupId of removed.reverse()) {
        const undone = await request.post(
          `/api/mixing/changes/groups/${groupId}/undo`,
        )
        expect(undone.ok(), await undone.text()).toBe(true)
      }
    }
    await context.close()
    await request.delete(`/api/users/${userId}`)
  })
})
