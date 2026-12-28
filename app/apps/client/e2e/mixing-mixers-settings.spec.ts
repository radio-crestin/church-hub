import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { startFakeX32 } from './helpers/fake-x32'
import { runTool } from './helpers/mixing-tool'
import { plugSoundCards } from './helpers/sound-cards'

/**
 * Settings › Mixing › Devices: the list and its one Add button. The Add window
 * searches the network by itself while it is open, adds what it finds with
 * one tap, and takes an address, a demo mixer or a virtual one; a demo never
 * takes the place of a real mixer in use.
 */

test.describe.configure({ mode: 'serial' })

const LIST = '/settings/mixing/devices'
let mixer: Awaited<ReturnType<typeof startFakeX32>>

async function savedMixers(request: APIRequestContext) {
  const res = await request.get('/api/mixing/consoles')
  return (await res.json()).data.consoles as {
    id: string
    kind: string
    host: string
    port: number
    name: string
    active: boolean
  }[]
}

/** The virtual mixers made here: all but the ready-made one. */
async function madeVirtual(request: APIRequestContext) {
  const res = await request.get('/api/mixing/mixers')
  const mixers = (await res.json()).data as {
    kind: string
    id: string
    name: string
  }[]
  return mixers.filter((m) => m.kind === 'virtual' && m.id !== 'virtual')
}

async function removeAllMixers(request: APIRequestContext) {
  await runTool(request, 'broadcast_enable', { enabled: false })
  for (const { id } of await madeVirtual(request))
    await runTool(request, 'device_remove', { deviceId: id })
  await request.post('/api/mixing/disconnect')
  for (const { id } of await savedMixers(request))
    await request.delete(`/api/mixing/consoles/${id}`)
}

/** What the network answers a search with; the count is of the searches made. */
async function answerSearch(page: Page, found: object[]) {
  const searches = { count: 0 }
  await page.route('**/api/mixing/discover', async (route) => {
    // A search asking one address is the real one.
    if (route.request().postDataJSON()?.host) return route.continue()
    searches.count++
    await route.fulfill({ json: { data: found } })
  })
  return searches
}

test.beforeAll(async ({ request }) => {
  plugSoundCards([
    {
      id: 'mic',
      name: 'USB microphone',
      inputs: 1,
      rate: 48_000,
      hz: 440,
      db: -12,
    },
  ])
  await runTool(request, 'mixer_inputs', { refresh: true })
  mixer = await startFakeX32()
})

test.beforeEach(async ({ page, request }) => {
  await removeAllMixers(request)
  await setAppLanguage(page, 'en')
})

test.afterAll(async ({ request }) => {
  await removeAllMixers(request)
  await mixer.close()
  plugSoundCards([])
})

test('Add finds a mixer by itself and adds it with one tap', async ({
  page,
  request,
}) => {
  await answerSearch(page, [
    {
      kind: 'x32',
      host: '127.0.0.1',
      port: mixer.port,
      name: 'Hall desk',
      model: 'X32RACK',
    },
  ])
  await page.goto(LIST)
  await page.getByTestId('mixers-add').click()
  const add = page.getByTestId('add-mixer-window')
  await expect(add).toContainText('Hall desk')
  await add.getByTestId('add-mixer-found-add').click()

  await expect(add).toBeHidden()
  await expect(page.getByTestId('mixers-list')).toContainText('Hall desk')
  const [saved] = await savedMixers(request)
  expect(saved).toMatchObject({ kind: 'x32', port: mixer.port, active: true })

  // Found again, it is only named as known.
  await page.getByTestId('mixers-add').click()
  await expect(add).toContainText('In your list')
  await expect(add.getByTestId('add-mixer-found-add')).toHaveCount(0)
})

test('nothing found: it says so, searches again, and closing stops it', async ({
  page,
}) => {
  const searches = await answerSearch(page, [])
  await page.goto(`${LIST}?add=true`)
  const add = page.getByTestId('add-mixer-window')
  await expect(add.getByTestId('add-mixer-none')).toContainText(
    'No mixer found',
  )
  const before = searches.count
  await add.getByTestId('add-mixer-search-again').click()
  await expect.poll(() => searches.count).toBeGreaterThan(before)
  await expect(add.getByTestId('add-mixer-by-address')).toBeVisible()
  await expect(add.getByTestId('add-mixer-none')).toBeVisible()

  // Slow answers: closed during the first round, no second one is asked.
  await page.unroute('**/api/mixing/discover')
  let asked = 0
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route('**/api/mixing/discover', async (route) => {
    asked++
    await held
    await route.fulfill({ json: { data: [] } })
  })
  await add.getByTestId('add-mixer-search-again').click()
  await expect.poll(() => asked).toBe(1)
  await add.getByTestId('add-mixer-close').click()
  await expect(add).toBeHidden()
  const answered = page.waitForResponse('**/api/mixing/discover')
  answer()
  await answered
  // The next thing the page asks comes after any round it would have started.
  await page.getByTestId('mixers-add').isVisible()
  await page.reload()
  await expect(page.getByTestId('mixing-settings-devices')).toBeVisible()
  expect(asked).toBe(1)
})

test('by address: a mixer that answers is added as what it is, a silent one on request', async ({
  page,
  request,
}) => {
  await answerSearch(page, [])
  await page.goto(`${LIST}?add=true`)
  const add = page.getByTestId('add-mixer-window')
  await add.getByTestId('add-mixer-by-address').click()
  await add.getByLabel('IP address').fill(`127.0.0.1:${mixer.port}`)
  await add.getByTestId('add-mixer-address-submit').click()
  await expect(add).toBeHidden()
  await expect(page.getByTestId('mixers-list')).toContainText('Hall desk')

  await page.getByTestId('mixers-add').click()
  await add.getByTestId('add-mixer-by-address').click()
  await add.getByLabel('IP address').fill('127.0.0.1:9')
  await add.getByTestId('add-mixer-address-submit').click()
  await expect(add.getByTestId('add-mixer-silent')).toBeVisible()
  await add.getByLabel('Which mixer is it?').selectOption('xair')
  await add.getByRole('button', { name: 'Add anyway' }).click()
  await expect(add).toBeHidden()

  const saved = await savedMixers(request)
  expect(saved.map(({ kind, active }) => ({ kind, active }))).toEqual([
    { kind: 'x32', active: true },
    { kind: 'xair', active: false },
  ])
})

test('by address: closed before the mixer answers, nothing is added; one in the list is not added twice', async ({
  page,
  request,
}) => {
  await page.goto(`${LIST}?add=true`)
  const add = page.getByTestId('add-mixer-window')
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  let asked = false
  await page.route('**/api/mixing/discover', async (route) => {
    if (!route.request().postDataJSON()?.host)
      return route.fulfill({ json: { data: [] } })
    asked = true
    await held
    await route.continue()
  })
  await add.getByTestId('add-mixer-by-address').click()
  await add.getByLabel('IP address').fill(`127.0.0.1:${mixer.port}`)
  await add.getByTestId('add-mixer-address-submit').click()
  await expect.poll(() => asked).toBe(true)
  await add.getByTestId('add-mixer-close').click()
  await expect(add).toBeHidden()
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.url().includes('/mixing/consoles'))
      writes.push(r.url())
  })
  const answered = page.waitForResponse('**/api/mixing/discover')
  answer()
  await (await answered).finished()
  // Opened again, the window has drawn since the answer came.
  await page.getByTestId('mixers-add').click()
  await expect(add.getByTestId('add-mixer-none')).toBeVisible()
  expect(writes).toEqual([])
  expect(await savedMixers(request)).toEqual([])

  await request.post('/api/mixing/consoles', {
    data: { kind: 'x32', host: '127.0.0.1', port: mixer.port, name: 'Hall' },
  })
  await page.goto(`${LIST}?add=true`)
  await add.getByTestId('add-mixer-by-address').click()
  await add.getByLabel('IP address').fill(`127.0.0.1:${mixer.port}`)
  await expect(add.getByTestId('add-mixer-known')).toContainText('Hall')
  await expect(add.getByTestId('add-mixer-address-submit')).toBeDisabled()
  expect(await savedMixers(request)).toHaveLength(1)
})

test('a demo is marked, leaves the real mixer in use, connects and is removed', async ({
  page,
  request,
}) => {
  await answerSearch(page, [])
  await request.post('/api/mixing/connect', {
    data: { kind: 'x32', host: '127.0.0.1', port: mixer.port },
  })
  await page.goto(`${LIST}?add=true`)
  await page.getByTestId('add-mixer-demo').click()
  await expect(page.getByTestId('add-mixer-window')).toBeHidden()

  const saved = await savedMixers(request)
  expect(saved.find((m) => m.active)?.kind).toBe('x32')
  const demo = saved.find((m) => m.kind === 'practice')
  const row = page.getByTestId(`mixer-row-${demo?.id}`)
  await expect(row.getByTestId('mixer-demo-badge')).toBeVisible()

  // Chosen over the real one, it says so, and one tap goes back.
  const real = saved.find((m) => m.active)
  await row.getByRole('button', { name: 'Connect' }).click()
  await expect(row).toContainText('Connected')
  await expect(
    page.getByText(`Demo mixer is in use now instead of ${real?.name}.`),
  ).toBeVisible()
  await page.getByRole('button', { name: `Back to ${real?.name}` }).click()
  await expect(page.getByTestId(`mixer-row-${real?.id}`)).toContainText(
    'Connected',
  )
  await row.getByRole('button', { name: 'Connect' }).click()
  await expect(row).toContainText('Connected')
  await row.getByRole('link').click()
  await expect(page.getByTestId('mixer-demo-badge')).toBeVisible()
  await page.getByTestId('mixer-name').getByRole('textbox').fill('Rehearsal')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByRole('heading', { name: 'Rehearsal', level: 1 }),
  ).toBeVisible()

  await expect(page.getByTestId('mixer-remove')).toContainText(
    'You can add a demo mixer again at any time.',
  )
  await page.getByTestId('mixer-remove-button').click()
  // The list is read again before the rest of the page: held here, so the
  // way back can't lean on which answer comes first.
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/mixing/status', async (route) => {
    await held
    await route.continue()
  })
  await page
    .getByTestId('mixer-remove-confirm')
    .getByRole('button', { name: 'Remove mixer' })
    .click()
  await expect(page).toHaveURL(new RegExp(`${LIST}$`))
  release()
  await expect(row).toHaveCount(0)
  expect((await savedMixers(request)).map((m) => m.kind)).toEqual(['x32'])
})

test('with no real mixer yet, the ready-made virtual one is listed, beside the way to add one', async ({
  page,
}) => {
  await page.goto(LIST)
  const row = page.getByTestId('mixer-row-virtual')
  await expect(row).toContainText('Virtual mixer')
  // It is mixed on this computer: there is nothing to connect.
  await expect(row.getByRole('button')).toHaveCount(0)
  await page
    .getByTestId('mixers-empty')
    .getByRole('button', { name: 'Add' })
    .click()
  await expect(page.getByTestId('add-mixer-window')).toBeVisible()
})

test('a virtual mixer is made from the Add window, listed beside the real one, opened, renamed and removed', async ({
  page,
  request,
}) => {
  const searches = await answerSearch(page, [])
  await request.post('/api/mixing/connect', {
    data: { kind: 'x32', host: '127.0.0.1', port: mixer.port },
  })
  await page.goto(LIST)
  await page.getByTestId('mixers-add').click()
  await expect(page.getByTestId('add-mixer-none')).toBeVisible()
  const searched = searches.count
  await page.getByTestId('add-mixer-virtual').click()
  const window = page.getByTestId('new-virtual-mixer')
  await expect(window).toBeVisible()
  await expect(page.getByTestId('add-mixer-window')).toHaveCount(0)
  await window.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await madeVirtual(request)).toEqual([])

  await page.getByTestId('mixers-add').click()
  await expect.poll(() => searches.count).toBeGreaterThan(searched)
  await page.getByTestId('add-mixer-virtual').click()
  await window.getByRole('checkbox', { name: 'USB microphone' }).check()
  await window.getByTestId('new-virtual-mixer-name').fill('Small hall')
  await window.getByTestId('new-virtual-mixer-create').click()

  // Its own page opens, and says it plays.
  await expect(
    page.getByRole('heading', { name: 'Small hall', level: 1 }),
  ).toBeVisible()
  await expect(page.getByTestId('virtual-mixer-state')).toContainText(
    'Mixed on this computer · On',
  )
  const [made] = await madeVirtual(request)
  // The way back is the list, with no window open again.
  await page.goBack()
  await expect(page.getByTestId('mixers-list')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const row = page.getByTestId(`mixer-row-${made?.id}`)
  await expect(row).toContainText('Small hall')
  await expect(row).toContainText('On')
  const real = (await savedMixers(request)).find((m) => m.active)
  expect(real?.kind).toBe('x32')
  await expect(page.getByTestId(`mixer-row-${real?.id}`)).toBeVisible()

  await row.getByRole('link').click()
  await page.getByTestId('virtual-mixer-open').click()
  await expect(page.getByTestId('broadcast-view')).toContainText('Small hall')

  // Typed the moment the page is back, before it runs again: it stays, and is saved.
  const name = page.getByTestId('virtual-mixer-name')
  await page.evaluate(typeOnceBack, 'Youth hall')
  await name.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Youth hall', level: 1 }),
  ).toBeVisible()
  await page.getByTestId('virtual-mixer-remove').click()
  await page
    .getByTestId('virtual-mixer-remove-confirm')
    .getByRole('button', { name: 'Remove' })
    .click()
  await expect(page).toHaveURL(new RegExp(`${LIST}$`))
  await expect(row).toHaveCount(0)
  expect(await madeVirtual(request)).toEqual([])
  expect((await savedMixers(request)).find((m) => m.active)?.id).toBe(real?.id)
})

test('a virtual mixer renamed and left at once: back on its page, everything works again', async ({
  page,
  request,
}) => {
  const { id } = await runTool<{ id: string }>(request, 'mixer_create', {
    name: 'Small hall',
  })
  await page.goto(`${LIST}/${id}`)
  const name = page.getByTestId('virtual-mixer-name')
  await expect(name).toHaveValue('Small hall')

  // The save is answered only once the page is left.
  let answer = () => {}
  const isLeft = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route('**/api/mixing/tools/device_update', async (route) => {
    await isLeft
    await route.continue()
  })
  await name.fill('Youth hall')
  await page.getByTestId('virtual-mixer-open').click()
  const desk = page.getByTestId('broadcast-view')
  await expect(desk).toBeVisible()
  answer()
  await expect(desk).toContainText('Youth hall')

  await selectAction(page, 'mixing-actions-menu', 'virtual-mixer-open-settings')
  await expect(name).toHaveValue('Youth hall')
  await expect(name).toBeEnabled()
  await expect(page.getByTestId('virtual-mixer-remove')).toBeEnabled()
})

test('from the mixer selector, Add mixer makes a virtual one too and opens its desk, on a phone', async ({
  page,
  request,
}) => {
  await answerSearch(page, [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/mixing')
  await page.getByTestId('mixing-console-badge').click()
  await page.getByTestId('mixer-picker').getByTestId('mixing-add-mixer').click()
  await page.getByTestId('add-mixer-virtual').click()
  const window = page.getByTestId('new-virtual-mixer')
  await window.getByTestId('new-virtual-mixer-name').fill('Foyer')
  await window.getByTestId('new-virtual-mixer-create').click()
  await expect(page.getByTestId('broadcast-view')).toContainText('Foyer')
  expect((await madeVirtual(request)).map((m) => m.name)).toEqual(['Foyer'])
})

/** Goes back and types a name in the same step its field returns to the page, then lets the page draw and run. */
function typeOnceBack(text: string) {
  return new Promise<void>((resolve) => {
    const seen = new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>(
        '[data-testid="virtual-mixer-name"]',
      )
      if (!field) return
      seen.disconnect()
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set?.call(field, text)
      field.dispatchEvent(new Event('input', { bubbles: true }))
      requestIdleCallback(() =>
        requestAnimationFrame(() => setTimeout(resolve)),
      )
    })
    seen.observe(document.body, { childList: true, subtree: true })
    history.back()
  })
}
