import { expect, test } from '@playwright/test'

const OUT = '/home/sf/.cache/sf-tmp/church-hub/T-317/shots'

for (const scheme of ['light', 'dark'] as const) {
  test(`header at 390, ${scheme}`, async ({ page, request }) => {
    const r = await request.post('/api/songs', {
      data: {
        title: 'Cât de mare ești Tu, Doamne, în toată slava Ta',
        slides: [{ content: '<p>Strofa unu</p>', sortOrder: 0 }],
      },
    })
    const id = ((await r.json()).data as { id: number }).id
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/songs/${id}`)
    await expect(page.getByTestId('song-edit')).toBeVisible({ timeout: 15000 })
    await page.screenshot({ path: `${OUT}/song-390-${scheme}.png` })
    await page.goto('/bible')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${OUT}/bible-390-${scheme}.png` })
    await request.delete(`/api/songs/${id}`)
  })
}
