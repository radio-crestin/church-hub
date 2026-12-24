import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

import {
  AI_MIXING_RECORDINGS,
  makeAiMixingRecording,
  removeAiMixingRecordings,
  tone,
} from './helpers/ai-mixing-recordings'
import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

const OUT = process.env.OUT!
const names = ['Kick', 'Snare', 'Bass', 'Keys', 'Lead Vox', 'Pastor']
const tracks = names.map((name, i) => ({
  index: i + 1,
  channel: i + 1,
  name,
  data: tone(80 * (i + 1), 6),
}))
test('shots', async ({ page, request }) => {
  test.setTimeout(150_000)
  mkdirSync(OUT, { recursive: true })
  removeAiMixingRecordings()
  const mk = (id: string, name: string, createdAt: string, more = {}) =>
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id,
      name,
      createdAt,
      tracks,
      ...more,
    })
  mk('a', 'Sunday morning service', '2026-10-18T07:30:00.000Z', {
    notes: [{ text: 'Kick is boomy', track: 1, atMs: 2000, by: 'user' }],
  })
  mk('b', 'Friday rehearsal', '2026-10-16T17:05:10.000Z', {
    tracks: tracks.map((t, i) => ({ ...t, lost: i > 3 })),
    manifest: { status: 'interrupted' },
  })
  mk(
    'c',
    'Youth evening with a very long name that goes on and on past the end of its row',
    '2025-09-12T18:00:00.000Z',
  )
  mk('d', 'Old test', '2025-09-01T18:00:00.000Z', {
    tracks: tracks.map((t) => ({ ...t, lost: true })),
  })
  mk('e', 'Conference', '2025-08-12T18:00:00.000Z')
  await request.post('/api/mixing/tools/recording_import_ai_mixing', {
    data: { ids: ['e'] },
  })
  for (const [name, lang, scheme, width, height] of [
    ['light', 'en', 'light', 1280, 800],
    ['dark', 'ro', 'dark', 1280, 800],
    ['phone', 'ro', 'light', 390, 844],
    ['phone-dark', 'en', 'dark', 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.unroute('**/api/settings/app_settings/theme')
    await page.route('**/api/settings/app_settings/theme', (r) =>
      r.fulfill({ json: { data: { key: 'theme', value: scheme } } }),
    )
    await setAppLanguage(page, lang)
    await page.goto('/mixing/?view=recordings')
    await page
      .getByRole('button', {
        name: lang === 'ro' ? 'Importă' : 'Import',
        exact: true,
      })
      .click()
    await expect(
      page.getByTestId('mixing-recordings-ai-mixing-computer'),
    ).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(OUT, `${name}-1-found.png`) })
    await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
    await expect(
      page.getByTestId('mixing-recordings-ai-mixing-list'),
    ).toBeVisible()
    await page.screenshot({ path: join(OUT, `${name}-2-list.png`) })
    const status = {
      recordings: 5,
      done: 2,
      bytes: 100,
      bytesDone: 43,
      waiting: { key: 'aiMixingRecordings.hold.live' },
    }
    const listed = await (
      await request.post('/api/mixing/tools/recording_list', { data: {} })
    ).json()
    await page.route('**/tools/recording_list', (r) =>
      r.fulfill({
        json: {
          ...listed,
          data: {
            ...listed.data,
            aiMixingImport: status,
            recordings: listed.data.recordings.map(
              (x: { imported: object }) => ({
                ...x,
                status: 'interrupted',
                error: { key: 'aiMixingRecordings.interrupted' },
                imported: {
                  ...x.imported,
                  missing: [
                    {
                      key: 'aiMixingRecordings.missing.sound',
                      params: { tracks: 'Lead Vox, Pastor' },
                    },
                  ],
                },
              }),
            ),
          },
        },
      }),
    )
    await page.goto('/mixing/?view=recordings')
    await page
      .getByTestId('mixing-recordings-row-e')
      .locator('button[aria-pressed]')
      .click()
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(OUT, `${name}-3-strip.png`) })
    await page.unroute('**/tools/recording_list')
  }
  removeAiMixingRecordings()
})

/** The clips of the task's video, 1920x1080. */
test('film', async ({ browser, baseURL, request }) => {
  test.setTimeout(150_000)
  await connectFreshPracticeMixer(request)
  await request.post('/api/mixing/tools/recording_delete', {
    data: { recordingId: 'e' },
  })
  removeAiMixingRecordings()
  const copy = mkdtempSync(join(homedir(), 'AI Mixing copy '))
  const mk = (
    root: string,
    id: string,
    name: string,
    createdAt: string,
    more = {},
  ) => makeAiMixingRecording(root, { id, name, createdAt, tracks, ...more })
  const note = (text: string, track: number | undefined, atMs: number) => ({
    text,
    track,
    atMs,
    by: 'user',
  })
  mk(
    AI_MIXING_RECORDINGS,
    's1',
    'Sunday morning service',
    '2026-10-18T07:30:00.000Z',
    {
      notes: [
        note('Kick is boomy', 1, 2000),
        note('Lovely choir', undefined, 4200),
      ],
    },
  )
  mk(
    AI_MIXING_RECORDINGS,
    's2',
    'Friday rehearsal',
    '2026-10-16T17:05:10.000Z',
    { tracks: tracks.map((t, i) => ({ ...t, lost: i > 3 })) },
  )
  mk(AI_MIXING_RECORDINGS, 's3', 'Youth evening', '2026-10-10T18:00:00.000Z')
  mk(
    join(copy, 'recordings'),
    'k1',
    'Easter service',
    '2026-04-05T07:30:00.000Z',
  )
  mk(join(copy, 'recordings'), 'k2', 'Baptism', '2026-05-24T07:30:00.000Z')
  const clip = async (name: string, act: (page: Page) => Promise<void>) => {
    const dir = join(OUT, name)
    const context = await browser.newContext({
      baseURL,
      storageState: 'e2e/.auth/super-admin-0.json',
      viewport: { width: 1920, height: 1080 },
      recordVideo: { dir, size: { width: 1920, height: 1080 } },
    })
    const page = await context.newPage()
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    await expect(
      page.getByRole('button', { name: 'Import', exact: true }),
    ).toBeVisible()
    await page.waitForTimeout(800)
    await act(page)
    await context.close()
  }
  const open = (page: Page) =>
    page.getByRole('button', { name: 'Import', exact: true }).click()
  try {
    await clip('list', async (page) => {
      await open(page)
      await page.waitForTimeout(2500)
      await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
      await page.waitForTimeout(7000)
    })
    await clip('bring', async (page) => {
      await open(page)
      await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
      await page.waitForTimeout(1200)
      await page
        .getByTestId('mixing-recordings-ai-mixing-row-s3')
        .getByRole('checkbox')
        .uncheck()
      await page.waitForTimeout(1200)
      await page.getByTestId('mixing-recordings-ai-mixing-start').click()
      await page.waitForTimeout(2000)
      await page
        .getByTestId('mixing-recordings-row-s1')
        .locator('button[aria-pressed]')
        .click()
      await page.waitForTimeout(1500)
      await page.keyboard.press('Space')
      await page.waitForTimeout(3500)
      await page.keyboard.press('Space')
      await page.waitForTimeout(500)
    })
    await clip('missing', async (page) => {
      await page
        .getByTestId('mixing-recordings-row-s2')
        .locator('button[aria-pressed]')
        .click()
      await page.waitForTimeout(5000)
    })
    await clip('wait', async (page) => {
      mk(
        AI_MIXING_RECORDINGS,
        'big',
        'Conference, day one',
        '2026-10-01T07:30:00.000Z',
        {
          tracks: tracks.slice(0, 2).map((t) => ({
            ...t,
            data: Buffer.alloc(0),
            silence: 2_500_000_000,
          })),
        },
      )
      await open(page)
      await page.getByTestId('mixing-recordings-ai-mixing-computer').click()
      await page.waitForTimeout(800)
      await page.getByTestId('mixing-recordings-ai-mixing-start').click()
      await page.waitForTimeout(700)
      mk(AI_MIXING_RECORDINGS, 'now', 'Now', new Date().toISOString(), {
        manifest: { status: 'recording', pid: process.pid },
      })
      await page.waitForTimeout(4500)
      await page.screenshot({ path: join(OUT, 'waiting.png') })
      await page.getByTestId('mixing-recordings-ai-mixing-cancel').click()
      await page.waitForTimeout(2500)
      await page
        .getByTestId('mixing-recordings-ai-mixing-cancel-confirm')
        .getByRole('button', { name: 'Cancel import' })
        .click()
      await page.waitForTimeout(1500)
    })
    rmSync(join(AI_MIXING_RECORDINGS, 'now'), { recursive: true })
    await clip('folder', async (page) => {
      await open(page)
      await page.waitForTimeout(1000)
      await page.getByRole('button', { name: basename(copy) }).click()
      await page.waitForTimeout(2500)
      await page.screenshot({ path: join(OUT, 'folder.png') })
      await page.getByTestId('mixing-recordings-ai-mixing-folder').click()
      await page.waitForTimeout(1800)
      await page.getByTestId('mixing-recordings-ai-mixing-start').click()
      await page.waitForTimeout(2500)
    })
  } finally {
    rmSync(copy, { recursive: true, force: true })
    removeAiMixingRecordings()
  }
})
