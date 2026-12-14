import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Mixing › Setup's layout: "Find a mixer" and "Connect by address" share a row
 * on a wide screen and keep one height whatever the search answered; the
 * mixer select is the same field as the inputs beside it. Runs in WebKit too,
 * where an unstyled <select> is drawn short and unfilled.
 */

const FOUND = [
  { kind: 'x32', host: '192.168.1.50', port: 10023, model: 'X32', name: 'FOH' },
  { kind: 'xair', host: '192.168.1.60', port: 10024, model: 'XR18', name: '' },
]

type SearchAnswer = 'none' | 'found' | 'error'

async function openSetupAfterSearch(page: Page, answer: SearchAnswer) {
  await page.route('**/api/mixing/discover', (route) =>
    answer === 'error'
      ? route.fulfill({ status: 500, json: { error: 'search failed' } })
      : route.fulfill({ json: { data: answer === 'found' ? FOUND : [] } }),
  )
  await page.goto('/mixing?tab=setup')
  await page.getByTestId('mixing-search-network').click()
  const findCard = page.getByTestId('mixing-find-consoles')
  const settled = {
    none: findCard.getByTestId('mixing-none-found'),
    found: findCard.getByText('192.168.1.60:10024'),
    error: findCard.getByText('The search didn’t work. Try again.'),
  }[answer]
  await expect(settled).toBeVisible()
}

async function cardHeights(page: Page) {
  const find = await page.getByTestId('mixing-find-consoles').boundingBox()
  const address = await page.getByTestId('mixing-connect-address').boundingBox()
  return { find: find?.height ?? 0, address: address?.height ?? 0 }
}

test.describe('Mixing setup layout', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await request.post('/api/mixing/disconnect')
  })

  for (const answer of ['none', 'found', 'error'] as const) {
    test(`the connection cards are one height on a wide screen (${answer})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1600, height: 1000 })
      await openSetupAfterSearch(page, answer)

      const { find, address } = await cardHeights(page)
      expect(Math.abs(find - address)).toBeLessThanOrEqual(1)
    })
  }

  test('stacked on a narrow screen, each card keeps its own height', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 1000 })
    await openSetupAfterSearch(page, 'none')

    const { find, address } = await cardHeights(page)
    expect(address - find).toBeGreaterThan(20)
  })

  test('the mixer select is the same filled field as the IP input', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto('/mixing?tab=setup')
    const select = page.getByLabel('Mixer', { exact: true })
    const host = page.getByLabel('IP address')

    const selectBox = await select.boundingBox()
    const hostBox = await host.boundingBox()
    expect(selectBox?.height).toBe(hostBox?.height)
    const fill = await host.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    )
    await expect(select).toHaveCSS('background-color', fill)
  })

  test('Connect says it needs the IP address until one is typed', async ({
    page,
  }) => {
    await page.goto('/mixing?tab=setup')
    const card = page.getByTestId('mixing-connect-address')
    const connect = card.getByRole('button', { name: 'Connect' })
    const hint = card.getByText('Type the IP address to connect.')

    await expect(connect).toBeDisabled()
    await expect(hint).toBeVisible()
    await expect(connect).toHaveAccessibleDescription(
      'Type the IP address to connect.',
    )

    await page.getByLabel('IP address').fill('192.168.1.50')
    await expect(connect).toBeEnabled()
    await expect(hint).toHaveCount(0)
  })
})
