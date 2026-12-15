import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { extractText } from 'unpdf'

import { selectAction } from './helpers/actions-menu'
import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'

/**
 * Song page: "Export as PDF", "Export to Word" and "Save to file" (OpenSong)
 * each hand over a file with the title, then every section label and its
 * lyrics, Romanian diacritics intact: a download in the browser, the native
 * save dialog in the desktop app. A save that fails says so in plain words.
 */
test.describe('Song print export', () => {
  const title = `Măreț ești, Doamne ${Date.now()}`
  let songId: number

  test.beforeAll(async ({ request }) => {
    const res = await request.post('/api/songs', {
      data: {
        title,
        slides: [
          { content: 'Prima strofă\ncu ăîșț ĂÎȘȚÂ', label: 'V1', sortOrder: 0 },
          { content: 'Aleluia, Aleluia', label: 'C1', sortOrder: 1 },
        ],
      },
    })
    songId = (await res.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
  })

  async function openSong(page: Page) {
    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto(`/songs/${songId}`)
  }

  async function download(page: Page, select: () => Promise<void>) {
    const downloadPromise = page.waitForEvent('download')
    await select()
    const file = await downloadPromise
    return {
      filename: file.suggestedFilename(),
      bytes: await readFile(await file.path()),
    }
  }

  const fromMenu = (page: Page, itemTestId: string) =>
    download(page, () => selectAction(page, 'song-actions-menu', itemTestId))

  test('exports the song as PDF, Word and OpenSong, in the browser and the desktop app', async ({
    page,
  }) => {
    await openSong(page)

    await test.step('PDF', async () => {
      const { filename, bytes } = await fromMenu(page, 'song-export-pdf')
      expect(filename).toMatch(/\.pdf$/)
      expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
      // A4 is 595 x 842 points
      expect(bytes.toString('latin1')).toMatch(
        /MediaBox\s*\[\s*0\s+0\s+595\.\d+\s+841\.\d+/,
      )
      const { totalPages, text } = await extractText(new Uint8Array(bytes), {
        mergePages: true,
      })
      expect(totalPages).toBeGreaterThan(0)
      for (const part of [
        'Măreț ești, Doamne',
        'V1',
        'Prima strofă',
        'ăîșț ĂÎȘȚÂ',
        'Aleluia, Aleluia',
      ]) {
        expect(text).toContain(part)
      }
    })

    await test.step('Word', async () => {
      const { filename, bytes } = await fromMenu(page, 'song-export-docx')
      expect(filename).toMatch(/\.docx$/)
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(bytes)
      const xml = await zip.file('word/document.xml')?.async('string')
      for (const part of [
        'Măreț ești, Doamne',
        'V1',
        'Prima strofă',
        'ăîșț ĂÎȘȚÂ',
        'Aleluia, Aleluia',
      ]) {
        expect(xml).toContain(part)
      }
    })

    await test.step('OpenSong', async () => {
      await selectAction(page, 'song-actions-menu', 'song-save-to-file')
      const { filename, bytes } = await download(page, () =>
        page
          .getByRole('dialog')
          .getByRole('button', { name: 'Export' })
          .click(),
      )
      expect(filename).toMatch(/\.opensong$/)
      const xml = bytes.toString('utf8')
      expect(xml).toContain('<song>')
      expect(xml).toContain('Măreț ești, Doamne')
      expect(xml).toContain('ăîșț ĂÎȘȚÂ')
    })

    await test.step('the desktop app hands the PDF to the shell, which asks where to save it', async () => {
      const desktop = await page.context().newPage()
      await fakeDesktopShell(desktop, {
        answers: { save_file_with_dialog: '/Users/test/Măreț.pdf' },
      })
      await openSong(desktop)
      await selectAction(desktop, 'song-actions-menu', 'song-export-pdf')
      await expect(
        desktop.getByText(/Song saved to file|Cântare salvată în fișier/),
      ).toBeVisible()
      const calls = await shellCalls(desktop)
      const save = calls.find((c) => c.command === 'save_file_with_dialog')
      const request = JSON.parse(
        decodeURIComponent(save?.headers?.['x-save-file'] ?? '{}'),
      )
      expect(request).toMatchObject({
        suggestedName: expect.stringMatching(/^Măreț ești, Doamne.*\.pdf$/),
        filterName: 'PDF',
        extensions: ['pdf'],
      })
      const bytes = Object.values(save?.args ?? {}) as number[]
      expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-')
      // The page never touches the dialog or the file system itself.
      const commands = calls.map((c) => c.command)
      expect(commands).not.toContain('plugin:dialog|save')
      expect(commands).not.toContain('plugin:fs|write_file')
      await desktop.close()
    })

    await test.step('a save the shell refuses says so plainly', async () => {
      const desktop = await page.context().newPage()
      await fakeDesktopShell(desktop, { refuse: ['save_file_with_dialog'] })
      await openSong(desktop)
      await selectAction(desktop, 'song-actions-menu', 'song-export-pdf')
      await expect(
        desktop.getByText(
          /Couldn't save the song to a file|Cântarea nu s-a putut salva în fișier/,
        ),
      ).toBeVisible()
      await expect(desktop.getByText(/not allowed/)).toHaveCount(0)
      await desktop.close()
    })
  })
})
