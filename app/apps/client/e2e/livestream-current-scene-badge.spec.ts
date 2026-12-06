import { expect, test } from '@playwright/test'

/**
 * The current OBS scene's "Current" badge is a solid red fill with white
 * text, so it stands out at a glance, in both themes.
 */

const SCENE = {
  id: 1,
  obsSceneName: 'tineri',
  displayName: 'tineri',
  isVisible: true,
  sortOrder: 0,
  shortcuts: [],
  contentTypes: [],
  mixerChannelActions: {},
  isCurrent: true,
}

const FILL = 'rgb(206, 44, 49)'
const TEXT = 'rgb(255, 255, 255)'

/** WCAG contrast ratio of two `rgb(r, g, b)` colours. */
function contrast(a: string, b: string) {
  const luminance = (color: string) => {
    const [r, g, blue] = (color.match(/\d+/g) ?? []).slice(0, 3).map(Number)
    const channel = (value: number) => {
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(blue)
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

for (const theme of ['light', 'dark'] as const) {
  test(`the current scene's badge is filled red with readable text (${theme})`, async ({
    page,
  }) => {
    // The app's theme setting, answered without touching the shared database
    await page.route('**/api/settings/app_settings/theme', (route) =>
      route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
    )
    await page.route('**/api/livestream/obs/scenes*', (route) =>
      route.fulfill({ json: { data: [SCENE] } }),
    )
    await page.goto('/livestream')
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))

    const badge = page.getByText(/^(Current|Curentă)$/)
    // Retrying checks: the scene list may re-render (refetch) while it is read
    await expect(badge, 'a solid fill').toHaveCSS('background-color', FILL)
    await expect(badge, 'white text').toHaveCSS('color', TEXT)
    expect(contrast(FILL, TEXT)).toBeGreaterThanOrEqual(4.5)
  })
}
