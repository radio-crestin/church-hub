import { expect, type Page, test } from '@playwright/test'

import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'

/**
 * Settings › Your songs › Export songs: a ZIP download in the browser, and in
 * the desktop app a folder the shell asks for and writes (one subfolder per
 * category), the page handing over only the files.
 */
test.describe('Song library export', () => {
  const category = `Laudă ${Date.now()}`
  const title = `Măreț ești, Doamne ${Date.now()}`
  const exportButton = /^(Export songs|Exportă cântările)$/
  let categoryId: number
  let songId: number

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/categories', {
      data: { name: category },
    })
    categoryId = (await created.json()).data.id
    const res = await request.post('/api/songs', {
      data: {
        title,
        categoryId,
        slides: [{ content: 'Prima strofă ăîșț', label: 'V1', sortOrder: 0 }],
      },
    })
    songId = (await res.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/categories/${categoryId}`)
  })

  /** The export dialog, set to this test's category only. */
  async function openExport(page: Page) {
    await page.goto('/settings/songs/your-songs')
    await page.getByRole('button', { name: exportButton }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText(/^(By category|După categorie)$/).click()
    await dialog.getByTestId('category-picker').click()
    await page
      .getByTestId('category-picker-option')
      .filter({ hasText: category })
      .click()
    return dialog
  }

  test('exports the songs: a ZIP in the browser, a folder the desktop shell writes', async ({
    page,
  }) => {
    await test.step('downloads every song in a ZIP in the browser', async () => {
      const dialog = await openExport(page)
      await dialog.getByRole('button', { name: /ZIP/ }).click()
      const download = page.waitForEvent('download')
      await dialog.getByRole('button', { name: exportButton }).click()
      const file = await download

      expect(file.suggestedFilename()).toMatch(/^songs-export-.*\.zip$/)
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(
        await (await import('node:fs/promises')).readFile(await file.path()),
      )
      const xml = await zip
        .file(`${category}/${title}.opensong`)
        ?.async('string')
      expect(xml).toContain('ăîșț')
    })

    await test.step('has the desktop shell write the songs into a folder', async () => {
      const desktop = await page.context().newPage()
      await fakeDesktopShell(desktop, {
        answers: { save_files_to_folder_with_dialog: '/Users/test/Cântări' },
      })
      const dialog = await openExport(desktop)
      await dialog.getByRole('button', { name: /^Folder/ }).click()
      await dialog.getByRole('button', { name: exportButton }).click()
      const command = 'save_files_to_folder_with_dialog'
      await expect
        .poll(async () => (await shellCalls(desktop)).map((c) => c.command))
        .toContain(command)

      const calls = await shellCalls(desktop)
      const save = calls.find((c) => c.command === command)
      // [u32 list length][list JSON][each file's bytes]
      const body = Buffer.from(Object.values(save?.args ?? {}) as number[])
      const listLength = body.readUInt32BE(0)
      const list = JSON.parse(body.subarray(4, 4 + listLength).toString()) as {
        path: string
        size: number
      }[]
      const index = list.findIndex(
        (f) => f.path === `${category}/${title}.opensong`,
      )
      expect(index).toBeGreaterThanOrEqual(0)
      const start =
        4 +
        listLength +
        list.slice(0, index).reduce((sum, f) => sum + f.size, 0)
      const xml = body.subarray(start, start + list[index].size).toString()
      expect(xml).toContain('ăîșț')
      expect(
        calls
          .map((c) => c.command)
          .filter((c) => /^plugin:(dialog|fs)\|/.test(c)),
      ).toEqual([])
    })
  })
})
