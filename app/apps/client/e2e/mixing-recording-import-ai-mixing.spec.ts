import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  AI_MIXING_IN_HOME,
  AI_MIXING_RECORDINGS,
  makeAiMixingRecording,
  removeAiMixingRecordings,
  tone,
} from './helpers/ai-mixing-recordings'
import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'
import { soundIsRead } from './helpers/recording-sound'

/**
 * Bringing AI Mixing's recordings from the Import dialog (CH-383): found by
 * themselves, chosen from a list with the space they need, then played like
 * any other; an import that waits says why, and Cancel keeps what is over.
 */

test.describe.configure({ mode: 'serial' })

const kick = { index: 1, name: 'Kick', channel: 1, data: tone(60, 4) }
const vocal = { index: 9, name: 'Lead Vox', channel: 13, data: tone(440, 4) }

async function tool(request: APIRequestContext, name: string, data = {}) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data
}

async function forget(request: APIRequestContext) {
  await tool(request, 'recording_import_ai_mixing_cancel')
  const { recordings } = (await tool(request, 'recording_list')) as {
    recordings: { id: string; imported: { format: string } | null }[]
  }
  for (const { id, imported } of recordings) {
    if (imported?.format !== 'aiMixing') continue
    await tool(request, 'recording_delete', { recordingId: id })
  }
  removeAiMixingRecordings()
}

const aiRow = (page: Page, id: string) =>
  page.getByTestId(`mixing-recordings-ai-mixing-row-${id}`)
const row = (page: Page, id: string) =>
  page.getByTestId(`mixing-recordings-row-${id}`)

async function openList(page: Page, language: 'en' | 'ro') {
  await setAppLanguage(page, language)
  await page.goto('/mixing/?view=recordings')
  await page
    .getByRole('button', { name: language === 'ro' ? 'Importă' : 'Import' })
    .click()
  await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
  await expect(
    page.getByTestId('mixing-recordings-ai-mixing-list'),
  ).toBeVisible()
}

test.describe("Mixing: AI Mixing's recordings in the Import dialog", () => {
  test.beforeEach(({ request }) => forget(request))
  test.afterAll(async ({ request }) => {
    await forget(request)
    // Left connected, its channel names would move the next spec's import.
    await resetPracticeMixer(request)
  })

  test('are listed, brought and played, and one says what it lacks', async ({
    page,
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'sunday',
      name: 'Sunday morning',
      createdAt: '2026-10-18T07:30:00.000Z',
      tracks: [kick, { ...vocal, lost: true }],
      notes: [{ text: 'The kick is boomy', track: 1, atMs: 1250, by: 'user' }],
    })
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'rehearsal',
      name: 'Friday rehearsal',
      createdAt: '2026-10-16T17:05:10.000Z',
      tracks: [vocal, { ...kick, data: Buffer.alloc(kick.data.length) }],
    })
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'nothing',
      name: 'Nothing came in',
      createdAt: '2026-10-15T17:05:10.000Z',
      tracks: [{ ...kick, data: Buffer.alloc(kick.data.length) }],
    })
    await openList(page, 'en')
    // One of pure silence says so, and can't be chosen.
    await expect(aiRow(page, 'nothing')).toContainText('No sound')
    await expect(aiRow(page, 'nothing')).toContainText(
      'AI Mixing recorded only silence on every track.',
    )
    await expect(aiRow(page, 'nothing').getByRole('checkbox')).toBeDisabled()
    await expect(
      page.getByTestId('mixing-recordings-ai-mixing-left-out'),
    ).toHaveText('1 recording has no sound to bring. The list says why.')
    await expect(aiRow(page, 'sunday')).toContainText('1 track · 1 note')
    await expect(aiRow(page, 'sunday')).toContainText(
      'No sound was found for: Lead Vox.',
    )
    // Everything not here yet is chosen; one is left for later.
    const start = page.getByTestId('mixing-recordings-ai-mixing-start')
    await expect(start).toHaveText('Import 2 recordings')
    await expect(
      page.getByTestId('mixing-recordings-ai-mixing-space'),
    ).toContainText('1.7 MB needed')
    await aiRow(page, 'rehearsal').getByRole('checkbox').uncheck()
    await expect(start).toHaveText('Import 1 recording')
    await start.click()

    await expect(row(page, 'sunday')).toContainText('Incomplete')
    await expect(row(page, 'rehearsal')).toHaveCount(0)
    await row(page, 'sunday').locator('button[aria-pressed]').click()
    const player = page.getByTestId('mixing-recordings-player')
    await expect(player.getByTestId('mixing-recordings-incomplete')).toHaveText(
      'No sound was found for: Lead Vox.',
    )
    await soundIsRead(request, 'sunday')
    await expect(
      player.getByTestId('mixing-recordings-waveform-status'),
    ).toHaveCount(0)
    await player
      .getByTestId('mixing-recordings-waveform-1')
      .getByRole('button')
      .hover()
    await expect(page.getByRole('tooltip')).toContainText('The kick is boomy')
    await tool(request, 'playback_start', { recordingId: 'sunday' })
    await expect
      .poll(
        async () =>
          (await tool(request, 'playback_status')).playback?.positionMs ?? 0,
      )
      .toBeGreaterThan(0)
    await tool(request, 'playback_stop')

    // A track of silence says so on its lane; one with sound says nothing.
    await tool(request, 'recording_import_ai_mixing', { ids: ['rehearsal'] })
    await expect(row(page, 'rehearsal')).toBeVisible()
    await row(page, 'rehearsal').locator('button[aria-pressed]').click()
    await expect(player.getByTestId('mixing-recordings-lane-sound')).toHaveText(
      ['No sound on this track'],
    )

    // It is not offered again.
    await page.getByRole('button', { name: 'Import' }).click()
    await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
    await expect(aiRow(page, 'sunday')).toContainText('Already here')
    await expect(aiRow(page, 'sunday').getByRole('checkbox')).toBeDisabled()
  })

  test('say in Romanian why the import waits, and Cancel keeps what is over', async ({
    page,
    request,
  }) => {
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'short',
      name: 'Scurtă',
      createdAt: '2026-10-18T07:30:00.000Z',
      tracks: [kick],
    })
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'long',
      name: 'Lungă',
      createdAt: '2026-10-11T07:30:00.000Z',
      tracks: [{ ...kick, silence: 1_500_000_000 }],
    })
    await openList(page, 'ro')
    const started = page.waitForResponse('**/tools/recording_import_ai_mixing')
    await page.getByTestId('mixing-recordings-ai-mixing-start').click()
    await started
    // The short one is over before AI Mixing starts to record.
    await expect
      .poll(
        async () =>
          (await tool(request, 'recording_list')).aiMixingImport?.done,
        { intervals: [20] },
      )
      .toBe(1)
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'now',
      name: 'Acum',
      createdAt: new Date().toISOString(),
      tracks: [kick],
      manifest: { status: 'recording', pid: process.pid },
    })
    const strip = page.getByTestId('mixing-recordings-ai-mixing-import')
    await expect(strip).toContainText(
      'AI Mixing înregistrează acum, așa că importul așteaptă până termină.',
    )
    await expect(strip).toContainText('1 din 2 înregistrări')
    await strip.getByTestId('mixing-recordings-ai-mixing-cancel').click()
    await page
      .getByTestId('mixing-recordings-ai-mixing-cancel-confirm')
      .getByRole('button', { name: 'Anulează importul' })
      .click()
    await expect(strip).toHaveCount(0)
    await expect(row(page, 'short')).toBeVisible()
    await expect(row(page, 'long')).toHaveCount(0)
  })
})

test.describe('Mixing: a recording brought empty, on screen while it is repaired', () => {
  const server = new ExtraServer()
  const home = join(server.dataDir, 'home')
  const theirs = join(home, AI_MIXING_IN_HOME)
  test.afterAll(() => server.dispose())

  test('the open player shows its sound once it is back, and asks for nothing again and again before', async ({
    browser,
  }) => {
    const make = (id: string, createdAt: string, manifest = {}) =>
      makeAiMixingRecording(theirs, {
        id,
        name: id,
        createdAt,
        tracks: [kick, vocal],
        manifest,
      })
    make('empty', '2026-10-18T07:30:00.000Z')
    await server.start({ CHURCH_HUB_USER_HOME: home })
    let api = await server.adminRequest()
    await tool(api, 'recording_import_ai_mixing', { ids: 'all' })
    await expect
      .poll(async () => (await tool(api, 'recording_list')).aiMixingImport)
      .toBeNull()
    const { tracks } = (await tool(api, 'recording_files', {
      recordingId: 'empty',
    })) as { tracks: { file: string }[] }
    await api.dispose()
    await server.stop()

    // As an older version left it: only silence, never checked.
    for (const { file } of tracks) {
      writeFileSync(file, readFileSync(file).fill(0, 80))
    }
    withDatabase(server.databasePath, (db) => {
      db.prepare(
        `UPDATE mixing_recordings SET imported = json_remove(imported, '$.silent')`,
      ).run()
    })
    // AI Mixing records, so the repair waits.
    const running = make('now', new Date().toISOString(), {
      status: 'recording',
      pid: process.pid,
    })
    await server.start({ CHURCH_HUB_USER_HOME: home })
    api = await server.adminRequest()
    const context = await browser.newContext({
      baseURL: server.baseURL,
      storageState: await api.storageState(),
    })
    try {
      const page = await context.newPage()
      await setAppLanguage(page, 'en')
      await page.goto('/mixing/?view=recordings&recording=empty')
      const nothing = page.getByText('No sound on this track')
      await expect(nothing).toHaveCount(2)

      let lists = 0
      page.on('request', (request) => {
        if (request.url().endsWith('/tools/recording_list')) lists++
      })
      // Time is what is tested: nothing changes while the repair waits, so the page has nothing to read.
      await page.waitForTimeout(2000)
      expect(lists).toBeLessThanOrEqual(1)

      rmSync(running, { recursive: true })
      await expect
        .poll(
          async () =>
            (
              (await tool(api, 'recording_list')) as {
                recordings: { imported: { silent?: boolean } }[]
              }
            ).recordings.map((r) => r.imported.silent),
          { timeout: 30_000 },
        )
        .toEqual([false])
      // Nothing here asks the server for the waveform: that alone would make the page read it again.
      await expect(nothing).toHaveCount(0)
    } finally {
      await context.close()
      await api.dispose()
    }
  })
})
