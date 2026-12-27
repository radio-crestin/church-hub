import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

import { makeAiMixingRecording, tone } from './helpers/ai-mixing-recordings'
import { setAppLanguage } from './helpers/app-language'
import { fakeDesktopShell, shellCalls } from './helpers/fake-desktop-shell'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * Show folder in the recordings list. In the desktop app on Windows the app
 * itself opens the folder, at the recording's file, so Explorer comes in
 * front (the server's could open behind it); a folder that is gone is said
 * under the list, there and in a browser.
 */

const NAME = 'Left in place'
const REVEAL = 'plugin:opener|reveal_item_in_dir'

let folder: string
let recordingId: string

test.beforeAll(async ({ request }) => {
  folder = join(
    makeAiMixingRecording(makeTempDir('church-hub-folder-'), {
      id: 'Slujbă, ora 10',
      name: NAME,
      createdAt: '2026-10-18T07:30:00.000Z',
      tracks: [{ index: 1, name: 'Voce', channel: 1, data: tone(440, 1) }],
    }),
    'tracks',
  )
  const res = await request.post('/api/mixing/tools/recording_import', {
    data: { path: folder, name: NAME },
  })
  expect(res.status(), await res.text()).toBe(200)
  recordingId = (await res.json()).data.recording.id
})

test.afterAll(async ({ request }) => {
  await request.post('/api/mixing/tools/recording_delete', {
    data: { recordingId },
  })
  removeTempDir(join(folder, '..', '..'))
})

async function showFolder(page: Page) {
  await page.getByTestId(`mixing-recordings-menu-${recordingId}`).click()
  await page.getByRole('menuitem', { name: 'Show folder' }).click()
}

test.describe('in the desktop app on Windows', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
  })

  test("the app opens a recording's folder at its file, and says when it is gone", async ({
    page,
  }) => {
    await fakeDesktopShell(page)
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    await showFolder(page)
    const revealed = async () =>
      (await shellCalls(page)).filter((call) => call.command === REVEAL)
    await expect
      .poll(async () => (await revealed()).map((call) => call.args))
      .toEqual([{ paths: [join(folder, '01 Voce.wav')] }])

    rmSync(folder, { recursive: true })
    await showFolder(page)
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: "isn't on the computer running Church Hub anymore" }),
    ).toContainText(folder)
    expect(await revealed()).toHaveLength(1)
  })
})
