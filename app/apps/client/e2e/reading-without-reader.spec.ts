import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A Bible reading's reader is optional: a plain "Ioan 3:16" goes into a
 * presentation from the add menu, its row and slide show the reference with
 * no name, and "Edit as text" writes it and reads it back without one.
 */

test.use({ viewport: { width: 1440, height: 900 } })

interface Reading {
  personName: string
  reference: string
}

async function readings(request: APIRequestContext, id: number) {
  const res = await request.get(`/api/schedules/${id}`)
  const items = (await res.json()).data.items as {
    verseteTineriEntries: Reading[]
  }[]
  return items.flatMap((item) =>
    item.verseteTineriEntries.map((e) => `${e.personName}|${e.reference}`),
  )
}

test('a reading needs no reader, from the menu and as text', async ({
  page,
  request,
}) => {
  const res = await request.post('/api/schedules', {
    data: { title: `E2E Reading ${Date.now()}` },
  })
  const id: number = (await res.json()).data.id
  try {
    await page.goto(`/schedules/${id}`)
    await page.getByTestId('schedule-add-item').click()
    await page.getByTestId('add-schedule-item-verseteTineri').click()
    const modal = page.getByTestId('insert-slide-modal')
    await expect(
      modal.getByPlaceholder(/^(Nume \(opțional\)|Name \(optional\))$/),
    ).toBeVisible()
    await modal.getByPlaceholder(/Gen 1:1/).fill('Ioan 3:16')
    await expect(modal.getByText('Ioan 3:16', { exact: true })).toBeVisible()
    await modal.getByTestId('insert-slide-save').click()
    await expect(modal).toBeHidden()
    await expect.poll(() => readings(request, id)).toEqual(['|Ioan 3:16'])

    // The row is the reference alone, no dangling dash.
    const row = page.getByTestId('schedule-item')
    await expect(row.getByText('Ioan 3:16', { exact: true })).toBeVisible()
    await expect(row.getByText(/[–-] Ioan 3:16/)).toHaveCount(0)

    // As text: written without a name, and a reference alone (dash and all)
    // is read back as a reading.
    await page
      .getByRole('button', { name: /Edit as text|Editează ca text/ })
      .click()
    const textarea = page.locator('dialog[open] textarea')
    await expect(textarea).toHaveValue(/^Ioan 3:16 \[VT\]$/m)
    await textarea.fill('Ioan 3:16-18 [VT]\nAna - Psalmii 23:1 [VT]')
    await page
      .locator('dialog[open]')
      .getByRole('button', { name: /^(Save|Salvează)$/ })
      .click()
    await expect
      .poll(() => readings(request, id))
      .toEqual(['|Ioan 3:16-18', 'Ana|Psalmii 23:1'])

    // A wrong reference says what a reading looks like, the name optional,
    // and quotes the line the way the rest of the app quotes.
    await page
      .getByRole('button', { name: /Edit as text|Editează ca text/ })
      .click()
    const dialog = page.locator('dialog[open]')
    await dialog.locator('textarea').fill('Ana - Nosuchbook 1:1 [VT]')
    await dialog.getByRole('button', { name: /^(Save|Salvează)$/ }).click()
    await expect(dialog).toContainText(
      /like “John 3:16” or “Ana - John 3:16”|de exemplu „Ioan 3:16” sau „Ana - Ioan 3:16”/,
    )
    await expect(dialog).toContainText(
      /“Ana - Nosuchbook 1:1”|„Ana - Nosuchbook 1:1”/,
    )
    await expect(dialog).not.toContainText('"Ana - Nosuchbook 1:1"')
    await expect(dialog).not.toContainText(/Name - Reference|Nume - Referință/)
  } finally {
    await request.delete(`/api/schedules/${id}`)
  }
})
