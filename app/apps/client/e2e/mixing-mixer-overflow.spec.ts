import { expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The mixer scrolls its strips inside its own row: the page never scrolls
 * sideways. A compact knob's hidden label (`sr-only`, so absolutely placed)
 * once had no positioned box around it: it escaped the strips' scroller, and
 * scrolling a control into view slid the whole app several screens left.
 */
test.describe('Mixing: the mixer fits the window', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the page never scrolls sideways, with or without the agent pane', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-strip-ch/13')).toBeVisible()
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
    await expect.poll(overflow).toBeLessThanOrEqual(0)

    const toggle = page.getByTestId('mixing-pane-toggle-agent')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    await expect(page.getByTestId('mixing-agent-tab-pages')).toBeVisible()
    await expect.poll(overflow).toBeLessThanOrEqual(0)
  })
})
