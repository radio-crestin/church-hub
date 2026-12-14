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

  const downloadFrom = async (page: Page, itemTestId: string) => {
    await openSong(page)
    return download(page, () =>
      selectAction(page, 'song-actions-menu', itemTestId),
    )
  }

  test('exports the song as a PDF', async ({ page }) => {
    const { filename, bytes } = await downloadFrom(page, 'song-export-pdf')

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
    expect(text).toContain('Măreț ești, Doamne')
    expect(text).toContain('V1')
    expect(text).toContain('Prima strofă')
    expect(text).toContain('ăîșț ĂÎȘȚÂ')
    expect(text).toContain('Aleluia, Aleluia')
  })

  test('exports the song as a Word document', async ({ page }) => {
    const { filename, bytes } = await downloadFrom(page, 'song-export-docx')

    expect(filename).toMatch(/\.docx$/)
    expect(bytes.subarray(0, 2).toString()).toBe('PK')

    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(bytes)
    const xml = await zip.file('word/document.xml')?.async('string')
    expect(xml).toContain('Măreț ești, Doamne')
    expect(xml).toContain('V1')
    expect(xml).toContain('Prima strofă')
    expect(xml).toContain('ăîșț ĂÎȘȚÂ')
    expect(xml).toContain('Aleluia, Aleluia')
  })

  test('saves the song as an OpenSong file', async ({ page }) => {
    await openSong(page)
    await selectAction(page, 'song-actions-menu', 'song-save-to-file')
    const { filename, bytes } = await download(page, () =>
      page.getByRole('dialog').getByRole('button', { name: 'Export' }).click(),
    )

    expect(filename).toMatch(/\.opensong$/)
    const xml = bytes.toString('utf8')
    expect(xml).toContain('<song>')
    expect(xml).toContain('Măreț ești, Doamne')
    expect(xml).toContain('ăîșț ĂÎȘȚÂ')
  })

  test.describe('in the desktop app', () => {
    test('hands the PDF to the shell, which asks where to save it', async ({
      page,
    }) => {
      await fakeDesktopShell(page, {
        answers: { save_file_with_dialog: '/Users/test/Măreț.pdf' },
      })
      await openSong(page)
      await selectAction(page, 'song-actions-menu', 'song-export-pdf')
      // The desktop app starts in Romanian.
      await expect(
        page.getByText(/Song saved to file|Cântare salvată în fișier/),
      ).toBeVisible()

      const calls = await shellCalls(page)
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
    })

    test('says plainly when the save is refused', async ({ page }) => {
      // A window the shell doesn't let save refuses the command outright.
      await fakeDesktopShell(page, { refuse: ['save_file_with_dialog'] })
      await openSong(page)
      await selectAction(page, 'song-actions-menu', 'song-export-pdf')

      await expect(
        page.getByText(
          /Couldn't save the song to a file|Cântarea nu s-a putut salva în fișier/,
        ),
      ).toBeVisible()
      await expect(page.getByText(/not allowed/)).toHaveCount(0)
    })
  })
})
