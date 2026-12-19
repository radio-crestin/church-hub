import { expect, test } from '@playwright/test'

/**
 * Romanian names a psalm in the singular, with its article: "Psalmul 23".
 * The Bible search opens Psalmii 23 for it (it searched the text for the
 * word "psalmul" instead), and a reading in a presentation accepts it too.
 */

test.use({ viewport: { width: 1440, height: 900 } })

test('"Psalmul 23" opens Psalmii 23, and a reading accepts "Psalmul 23:1-3"', async ({
  page,
  request,
}) => {
  await test.step('"Psalmul 23" opens Psalmii 23 in the Bible search', async () => {
    await page.goto('/bible')
    const search = page.getByPlaceholder(/search|caută/i).first()
    await search.fill('Psalmul 23')
    await expect(page).toHaveURL(/chapter=23/)
    // The page's title; the verses list labels each chapter it holds too.
    await expect(page.getByTestId('page-title')).toHaveText(
      /^(Psalmii|Psalms) 23$/,
    )
  })
  await test.step('a reading accepts "Psalmul 23:1-3"', async () => {
    const res = await request.post('/api/schedules', {
      data: { title: `E2E Psalmul ${Date.now()}` },
    })
    const id: number = (await res.json()).data.id
    try {
      await page.goto(`/schedules/${id}`)
      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-verseteTineri').click()
      const modal = page.getByTestId('insert-slide-modal')
      await modal.getByPlaceholder(/^(Nume|Name)/).fill('Ana')
      await modal.getByPlaceholder(/Gen 1:1/).fill('Psalmul 23:1-3')
      await expect(
        modal.getByText(/^(Psalmii|Psalms) 23:1-3$/, { exact: false }),
      ).toBeVisible()
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
})
