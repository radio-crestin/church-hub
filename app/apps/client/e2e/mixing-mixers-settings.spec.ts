import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeX32 } from './helpers/fake-x32'

/**
 * Settings › Mixing › Devices: the list and its one Add button. The Add window
 * searches the network by itself while it is open, adds what it finds with
 * one tap, and takes an address or a demo mixer; a demo never takes the place
 * of a real mixer in use.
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

async function removeAllMixers(request: APIRequestContext) {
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

test.beforeAll(async () => {
  mixer = await startFakeX32()
})

test.beforeEach(async ({ page, request }) => {
  await removeAllMixers(request)
  await setAppLanguage(page, 'en')
})

test.afterAll(async ({ request }) => {
  await removeAllMixers(request)
  await mixer.close()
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

  await row.getByRole('button', { name: 'Connect' }).click()
  await expect(row).toContainText('Connected')
  await row.getByRole('link').click()
  await expect(page.getByTestId('mixer-demo-badge')).toBeVisible()
  await page.getByTestId('mixer-name').getByRole('textbox').fill('Rehearsal')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByRole('heading', { name: 'Rehearsal', level: 1 }),
  ).toBeVisible()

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
