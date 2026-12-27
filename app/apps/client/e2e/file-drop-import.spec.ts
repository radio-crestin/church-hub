import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import JSZip from 'jszip'

import { dropFile } from './helpers/drop-file'

/**
 * Songs dropped on the songs page: a PowerPoint (.pptx, and the old binary
 * .ppt) becomes a song and opens; a .chsongs (or plain ZIP) of OpenSong
 * files opens in Song discovery. OpenSong files have no extension, so a dot
 * in a name is not one: those songs used to be skipped, 168 of them missing
 * from the Resurse Creștine import (WhatsApp #65).
 */

const FIXTURES_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
)

async function deleteMatchingSongs(
  request: APIRequestContext,
  titleSubstring: string,
) {
  const resp = await request.get(
    `/api/songs/search?q=${encodeURIComponent(titleSubstring)}`,
  )
  for (const song of (await resp.json()).data ?? []) {
    if (
      (song.title as string)
        .toLowerCase()
        .includes(titleSubstring.toLowerCase())
    ) {
      await request.delete(`/api/songs/${song.id}`)
    }
  }
}

/** Drops a PowerPoint file and returns the song it made, once it opened. */
async function dropPresentation(page: Page, name: string, mimeType: string) {
  await page.goto('/songs')
  const created = page.waitForResponse(
    (resp) =>
      resp.url().includes('/api/songs') &&
      !resp.url().includes('/search') &&
      resp.request().method() === 'POST' &&
      resp.ok(),
    { timeout: 60_000 },
  )
  await dropFile(
    page,
    fs.readFileSync(path.join(FIXTURES_DIR, name)),
    name,
    mimeType,
  )
  const { data } = await (await created).json()
  expect(data.slides.length).toBeGreaterThan(0)
  await page.waitForURL(/\/songs\/\d+/, { timeout: 15_000 })
  await page.request.delete(`/api/songs/${data.id}`)
}

const openSong = (title: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<song>
  <title>${title}</title>
  <lyrics>[V1]
 ${title}, aleluia</lyrics>
</song>`

test('dropped PowerPoint and OpenSong files are imported', async ({ page }) => {
  // PPT (1997-2003 binary format) parsing is slow, especially on CI.
  test.setTimeout(180_000)

  await test.step('a .pptx becomes a song', async () => {
    await deleteMatchingSongs(page.request, 'Isus Hristos')
    await deleteMatchingSongs(page.request, 'mantuit')
    await dropPresentation(
      page,
      'Cand Isus Hristos m-a mantuit.pptx',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    )
  })

  await test.step('a .ppt becomes a song', async () => {
    await deleteMatchingSongs(page.request, 'Se cuvine')
    await dropPresentation(
      page,
      'Se cuvine.ppt',
      'application/vnd.ms-powerpoint',
    )
  })

  await test.step('OpenSong files with dots in their names are read', async () => {
    const ts = Date.now()
    const songs = [
      [`Cand suferi... - ${ts}`, 'Când suferi...', /Când suferi/],
      [
        `Domnul e adapostul si sprijinul meu. - ${ts}`,
        'Domnul e adăpostul și sprijinul meu.',
        /Domnul e adăpostul și sprijinul meu/,
      ],
      [
        `Cantarea lui Ezechia (Isaia 38.9-20) - ${ts}`,
        'Cântarea lui Ezechia (Isaia 38.9-20)',
        /Cântarea lui Ezechia/,
      ],
      [`Isus e Domnul - ${ts}`, 'Isus e Domnul', /Isus e Domnul/],
    ] as const
    // A plain ZIP of OpenSong files, laid out like resursecrestine.ro's.
    const zip = new JSZip()
    for (const [file, title] of songs) {
      zip.file(`cantece/${file}`, openSong(title))
    }
    await page.goto('/songs')
    await dropFile(
      page,
      await zip.generateAsync({ type: 'nodebuffer' }),
      `opensong-${ts}.chsongs`,
    )
    await expect(page).toHaveURL(/\/songs\/discover\?source=file-/)
    // The first comparison with a new database's library takes a fingerprint
    // of each of its 26,000 songs before it answers.
    for (const [, , shown] of songs) {
      await expect(page.getByRole('checkbox', { name: shown })).toBeVisible({
        timeout: 90_000,
      })
    }
  })
})
