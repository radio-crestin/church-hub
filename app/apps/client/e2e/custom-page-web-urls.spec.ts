import { expect, type Page, test } from '@playwright/test'

import { inAppPage, readSidebar, withPage } from './helpers/sidebar-setting'

/**
 * A custom page shows its URL in every app that lists the sidebar, so only
 * an http(s) web page is ever saved, shown or opened: a `javascript:` or
 * `data:` URL would run script in the app's own origin. A page framed from
 * the app's own origin gets no `allow-same-origin`, so it can't script the
 * app.
 */

const SIDEBAR_SETTING = '**/api/settings/app_settings/sidebar_configuration'
const NON_WEB_URLS = [
  'javascript:alert(document.domain)',
  'data:text/html,<script>alert(1)</script>',
]

/** Serves the page this sidebar, as if it were the one stored. */
async function serveSidebar(page: Page, sidebar: string) {
  await page.route(SIDEBAR_SETTING, async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    await route.fulfill({
      response,
      json: { ...body, data: { ...body.data, value: sidebar } },
    })
  })
}

test('a custom page is a web page only: the API refuses others, a stored one is never shown or opened, a page framed from the app’s own origin can’t script it', async ({
  request,
  page,
  baseURL,
}) => {
  await test.step('the settings API refuses a custom page that is not a web page', async () => {
    const sidebar = await readSidebar(request)
    for (const url of NON_WEB_URLS) {
      const response = await request.post('/api/settings/app_settings', {
        data: {
          key: 'sidebar_configuration',
          value: withPage(sidebar, inAppPage('custom_e2e_bad', 'Bad', url)),
        },
      })
      expect(response.status(), url).toBe(400)
    }
    // Nothing of them was kept.
    expect(await readSidebar(request)).toBe(sidebar)
  })
  await test.step('a stored non-web custom page is never shown or opened', async () => {
    const sidebar = await readSidebar(request)
    const dialogs: string[] = []
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message())
      void dialog.dismiss()
    })
    for (const [index, url] of NON_WEB_URLS.entries()) {
      const id = `custom_e2e_bad_${index}`
      await serveSidebar(page, withPage(sidebar, inAppPage(id, 'Bad', url)))
      await page.goto(`/custom-page/${id}`)
      await expect(page.getByTestId('custom-page-not-web')).toBeVisible()
      await expect(page.locator('iframe')).toHaveCount(0)
      await page.unroute(SIDEBAR_SETTING)
    }
    expect(dialogs).toEqual([])
  })
  await test.step('a page framed from the app’s own origin can’t script the app', async () => {
    const sidebar = await readSidebar(request)
    await page.route('https://example.com/**', (route) =>
      route.fulfill({ body: 'Example', contentType: 'text/html' }),
    )
    await serveSidebar(
      page,
      withPage(
        withPage(
          sidebar,
          inAppPage('custom_e2e_same', 'Same', `${baseURL}/songs`),
        ),
        inAppPage('custom_e2e_other', 'Other', 'https://example.com/'),
      ),
    )

    await page.goto('/custom-page/custom_e2e_same')
    const frame = page.locator('iframe')
    await expect(frame).toHaveAttribute('sandbox', /allow-scripts/)
    expect(await frame.getAttribute('sandbox')).not.toContain(
      'allow-same-origin',
    )

    await page.goto('/custom-page/custom_e2e_other')
    await expect(frame).toHaveAttribute('sandbox', /allow-same-origin/)
  })
})
