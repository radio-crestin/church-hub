import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Preparing Sunday's presentation (QA of the presenting flows): starting one
 * with nothing in it says what to add rather than "try again"; Bible verses
 * open titled for what they add, with a reading ready to type in; and a slide
 * added from the menu closes it instead of opening the menu again.
 */

test.use({ viewport: { width: 1440, height: 900 } })

async function createProgram(request: APIRequestContext) {
  const res = await request.post('/api/schedules', {
    data: { title: `E2E Adding ${Date.now()}` },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data.id as number
}

async function itemCount(request: APIRequestContext, id: number) {
  const res = await request.get(`/api/schedules/${id}`)
  return ((await res.json()).data.items as unknown[]).length
}

test('adding to an empty presentation: Start asks first, verses come ready, an announcement reads as its text', async ({
  page,
  request,
}) => {
  await test.step('Start on an empty presentation says to add something first', async () => {
    const id = await createProgram(request)
    try {
      const runRequests: string[] = []
      page.on('request', (r) => {
        if (r.url().endsWith(`/api/schedules/${id}/run`))
          runRequests.push(r.url())
      })
      await page.goto(`/schedules/${id}`)
      await page.getByTestId('schedule-run-button').click()

      await expect(
        page.getByText(
          /Adaugă întâi o cântare sau versete|Add a song or Bible verses first/,
        ),
      ).toBeVisible()
      await expect(
        page.getByText(/nu a putut porni|Couldn’t start the presentation/),
      ).toHaveCount(0)
      expect(runRequests).toHaveLength(0)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
  await test.step('Bible verses open with a reading ready, and adding them closes the menu', async () => {
    const id = await createProgram(request)
    try {
      await page.goto(`/schedules/${id}`)
      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-verseteTineri').click()

      const modal = page.getByTestId('insert-slide-modal')
      await expect(
        modal.getByRole('heading', {
          name: /^(Versete biblice|Bible verses)$/,
        }),
      ).toBeVisible()
      const name = modal.getByPlaceholder(/^(Nume|Name)/)
      await expect(name).toHaveCount(1)
      await expect(name).toBeFocused()

      await page.keyboard.type('Ana')
      await modal.getByPlaceholder(/Gen 1:1/).fill('Ioan 3:16')
      await expect(modal.getByText('Ioan 3:16', { exact: true })).toBeVisible()
      await modal.getByRole('button', { name: /^(Adaugă|Add)$/ }).click()

      await expect(modal).toBeHidden()
      await expect.poll(() => itemCount(request, id)).toBe(1)
      await expect(page.getByTestId('add-schedule-item-modal')).toBeHidden()
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
  await test.step('an announcement added from the menu closes it and its row reads as its text; Cancel goes back to the menu', async () => {
    const id = await createProgram(request)
    try {
      await page.goto(`/schedules/${id}`)
      const menu = page.getByTestId('add-schedule-item-modal')
      const announcement = /^(Anunț|Announcement)$/

      await page.getByTestId('schedule-add-item').click()
      await page.getByTestId('add-schedule-item-announcement').click()
      const modal = page.getByTestId('insert-slide-modal')
      await expect(
        modal.getByRole('heading', { name: announcement }),
      ).toBeVisible()
      await modal.getByRole('button', { name: /^(Anulează|Cancel)$/ }).click()
      await expect(menu).toBeVisible()

      await page.getByTestId('add-schedule-item-announcement').click()
      await modal
        .getByTestId('insert-slide-content')
        .locator('[contenteditable]')
        .click()
      await page.keyboard.type('Bine ați venit!')
      await modal.getByRole('button', { name: /^(Adaugă|Add)$/ }).click()

      await expect(modal).toBeHidden()
      await expect.poll(() => itemCount(request, id)).toBe(1)
      await expect(menu).toBeHidden()
      // Its row reads as its text, not as one more "Announcement".
      const row = page.getByTestId('schedule-item')
      await expect(row.getByText('Bine ați venit!').first()).toBeVisible()
      await expect(row.getByText(announcement)).toHaveCount(0)
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
})
