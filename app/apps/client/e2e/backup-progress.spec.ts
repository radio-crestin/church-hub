import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeDrive } from './helpers/fake-drive'
import { withDatabase } from './helpers/plain-secrets'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import en from '../src/i18n/locales/en/settings.json' with { type: 'json' }

/**
 * A backup or a restore runs on the server: wherever it was started, by hand
 * or by the schedule, every page of the app shows how far it is, a reload
 * too, and never a screen. It ends with a notification: done, or what went
 * wrong with "Try again"; a scheduled one that went well is only listed. The
 * server goes on answering while a church's whole library is copied.
 *
 * Drive is a stand-in that waits as long as a test needs, so a backup is
 * under way for as long as its progress is looked at.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const words = en.sections.backup.progress
const SLOW = { timeout: 120_000 }

const drive = new FakeDrive()
const server = new ExtraServer()
const folder = makeTempDir('church-hub-backup-progress-')
let api: APIRequestContext
let context: BrowserContext
let page: Page

const popUp = () => page.getByTestId('backup-progress-popup')
const news = () => page.getByTestId('notification-popup')
const percent = async () =>
  Number(
    await popUp().getByRole('progressbar').getAttribute('aria-valuenow', SLOW),
  )

async function configure(data: Record<string, unknown>) {
  const set = await api.put('/api/backup/config', { data })
  expect(set.ok()).toBe(true)
}

async function backupNotices() {
  const res = await api.get('/api/notifications')
  const notifications = (await res.json()).data as {
    kind: string
    readAt: number | null
    data: { kind: string; target: string; status: string }
  }[]
  return notifications.filter(({ kind }) => kind === 'backup')
}

/** Until the job the page is showing has ended, however slow the machine. */
const jobEnds = () =>
  expect
    .poll(
      async () =>
        (await (await api.get('/api/backup/job')).json()).data.job?.status,
      SLOW,
    )
    .not.toBe('running')

test.beforeAll(async ({ browser }) => {
  await drive.start()
  const env = {
    DRIVE_API_ORIGIN: drive.url,
    CHURCH_HUB_BACKUP_CHECK_MS: '1000',
  }
  await server.start(env)
  await server.stop()
  withDatabase(server.databasePath, (db) =>
    db
      .prepare(
        "INSERT INTO google_drive_auth (access_token, refresh_token, expires_at, email) VALUES ('ya29.e2e-progress', '1//e2e-progress', ?, 'e2e@example.com')",
      )
      .run(Math.floor(Date.now() / 1000) + 86_400),
  )
  await server.start(env)
  api = await server.adminRequest()
  context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
  await setAppLanguage(page, 'en')
})

test.afterAll(async () => {
  await context?.close()
  await api?.dispose()
  await server.dispose()
  await drive.stop()
  removeTempDir(folder)
})

test('a backup started by hand shows its progress on every page, after a reload too, never on a screen', async () => {
  const release = drive.hold()
  await page.goto('/settings/backup')
  await page
    .getByRole('button', { name: en.sections.backup.now.button })
    .click()
  await expect(popUp()).toContainText(words.running.backup.drive)
  // Drive has the whole file and has yet to answer.
  await expect(popUp()).toContainText(words.step.uploading, SLOW)
  await expect.poll(percent, SLOW).toBeGreaterThan(50)
  expect(await percent()).toBeLessThan(100)

  await page.getByTestId('sidebar-link-songs').click()
  await expect(page).toHaveURL(/\/songs/)
  await expect(popUp()).toContainText(words.running.backup.drive)
  await page.reload()
  await expect(popUp()).toContainText(words.running.backup.drive)

  // The notifications page has it on top, once.
  await page.goto('/notifications')
  await expect(page.getByTestId('backup-progress')).toHaveCount(1)
  await expect(
    page.getByTestId('notifications-panel').getByTestId('backup-progress'),
  ).toBeVisible()

  const screens = (await (await api.get('/api/screens')).json()).data as {
    id: number
  }[]
  const projector = await context.newPage()
  await projector.goto(`/screen/${screens[0].id}`)
  await expect(
    projector.getByTestId('screen-content').or(projector.locator('#app')),
  ).not.toHaveCount(0)
  await expect(projector.getByTestId('backup-progress')).toHaveCount(0)

  // A second one waits for the first to end.
  const second = await api.post('/api/backup/local/now')
  expect(second.status()).toBe(400)

  await page.goto('/songs')
  release()
  await expect(news()).toContainText(words.done.backup.drive, SLOW)
  await expect(popUp()).toHaveCount(0)
  await expect(projector.getByTestId('notification-popup')).toHaveCount(0)
  await projector.close()

  // A phone opened minutes later finds it in the list, no pop-up in its way.
  withDatabase(server.databasePath, (db) =>
    db
      .prepare('UPDATE notifications SET created_at = created_at - 120000')
      .run(),
  )
  await page.evaluate(() => localStorage.removeItem('notifications-seen'))
  await page.reload()
  await expect(page.getByTestId('sidebar-notifications-dot')).toBeVisible(SLOW)
  await expect(news()).toHaveCount(0)
})

test('a failed backup says what went wrong and is tried again from there', async () => {
  // A file where the folder should be: nothing can be written in it.
  const notAFolder = join(folder, 'a-file')
  writeFileSync(notAFolder, '')
  await configure({ localBackupPath: join(notAFolder, 'backups') })
  await page.goto('/settings/backup')
  await page.getByTestId('local-backup-now').click()
  await expect(news()).toContainText(words.failed.backup.local, SLOW)
  await expect(news()).toContainText(words.reason.local)

  await configure({ localBackupPath: folder })
  await page.goto('/songs')
  await page.goto('/notifications')
  await page.getByTestId('notification-backup-retry').click()
  await expect(
    page.getByTestId('notification-backup-done').first(),
  ).toContainText(words.done.backup.local, SLOW)
  // The failure is over: the list holds each kind's latest.
  await expect(page.getByTestId('notification-backup-failed')).toHaveCount(0)
})

test('a scheduled backup shows its progress and, gone well, is only listed', async () => {
  await api.delete('/api/notifications')
  await page.goto('/songs')
  const release = drive.hold()
  // Due now: neither kind was backed up in the last hour, as far as it knows.
  withDatabase(server.databasePath, (db) =>
    db
      .prepare(
        'UPDATE backup_config SET last_backup_at = 1, last_local_backup_at = 1, interval_hours = 1, auto_backup_enabled = 1',
      )
      .run(),
  )
  await expect(popUp()).toContainText(words.running.backup.drive, SLOW)
  release()
  await expect(popUp()).toHaveCount(0, SLOW)
  const notices = await backupNotices()
  expect(
    notices.map(({ data }) => `${data.target} ${data.status}`).sort(),
  ).toEqual(['drive done', 'local done'])
  expect(notices.every(({ readAt }) => readAt !== null)).toBe(true)
  await expect(news()).toHaveCount(0)
  await expect(page.getByTestId('sidebar-notifications-dot')).toHaveCount(0)
  await configure({ autoBackupEnabled: false })
})

/** Stop, Previous and Next get their own taps, from their top to their foot. */
async function expectTapsReachLiveBar(bar: string) {
  // The start-up picture fades out over a page just loaded.
  await expect(page.locator('#loading-screen:visible')).toHaveCount(0)
  for (const button of ['hide', 'prev', 'next']) {
    const target = page.getByTestId(`${bar}-${button}`)
    await expect(target).toBeInViewport()
    const hits = await target.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return [0.1, 0.5, 0.9].map((part) =>
        el.contains(
          document.elementFromPoint(x + width / 2, y + height * part),
        ),
      )
    })
    expect(hits, `${bar}-${button}`).toEqual([true, true, true])
  }
}

/** On each phone page, with a song on the screens and then with nothing. */
async function expectClearOfPhoneBars(
  card: Locator,
  songId: number,
  open: (path: string) => Promise<unknown>,
) {
  for (const phone of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
  ]) {
    await page.setViewportSize(phone)
    await api.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 1 },
    })
    for (const [path, bar] of [
      ['/songs', 'mobile-live-strip'],
      [`/songs/${songId}`, 'song-phone'],
      ['/bible', 'bible-phone'],
      ['/present', 'control-room-phone'],
    ]) {
      await open(path)
      await expect(card).toBeInViewport(SLOW)
      await expectTapsReachLiveBar(bar)
    }
    // Nothing on the screens: the card comes down to just above the tabs.
    await api.post('/api/presentation/clear')
    await expect(page.getByTestId('control-room-phone-hide')).toHaveCount(0)
    const [above, tabs] = [
      await card.boundingBox(),
      await page.getByTestId('mobile-tab-bar').boundingBox(),
    ]
    const gap = (tabs?.y ?? 0) - ((above?.y ?? 0) + (above?.height ?? 0))
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThan(20)
  }
}

test('on a phone neither the progress nor the notice after it is over the live bar or the tabs', async () => {
  await api.delete('/api/notifications')
  const created = await api.post('/api/songs', {
    data: {
      title: 'E2E Backup beside the live bar',
      slides: [1, 2, 3].map((n) => ({
        content: `<p>Strofa ${n}</p>`,
        sortOrder: n,
      })),
    },
  })
  const songId = (await created.json()).data.id as number
  const computer = { width: 1280, height: 720 }
  await page.setViewportSize(computer)

  const release = drive.hold()
  const backup = api.post('/api/backup/now', SLOW)
  await expect(popUp()).toBeVisible(SLOW)
  // A computer has it in the window's corner.
  const corner = await popUp().boundingBox()
  expect(Math.round((corner?.y ?? 0) + (corner?.height ?? 0))).toBe(640)
  expect(Math.round((corner?.x ?? 0) + (corner?.width ?? 0))).toBe(1264)

  await expectClearOfPhoneBars(popUp(), songId, (path) => page.goto(path))
  release()
  expect((await backup).status()).toBe(200)
  await expect(news()).toContainText(words.done.backup.drive, SLOW)
  await expectClearOfPhoneBars(news(), songId, async (path) => {
    // As if it had only just ended, and this window had not shown it yet.
    withDatabase(server.databasePath, (db) =>
      db.prepare('UPDATE notifications SET created_at = ?').run(Date.now()),
    )
    await page.evaluate(() => localStorage.removeItem('notifications-seen'))
    await page.goto(path)
  })

  await page.setViewportSize(computer)
  await api.delete('/api/notifications')
})

test('a restore shows its progress in every window, which reloads once it is done', async () => {
  const [file] = (await (await api.get('/api/backup/list')).json()).data
    .backups as { id: string }[]
  await page.goto('/songs')
  await page.evaluate(() => Object.assign(window, { beforeRestore: true }))

  const release = drive.hold()
  const restored = api.post('/api/backup/restore', {
    data: { fileId: file.id },
    ...SLOW,
  })
  await expect(popUp()).toContainText(words.running.restore.drive)
  await expect(popUp()).toContainText(words.step.downloading)
  await expect.poll(percent, SLOW).toBeGreaterThan(20)
  release()
  expect((await restored).status()).toBe(200)

  await expect(news()).toContainText(words.done.restore.drive, SLOW)
  // The notice can still reach the page it is starting over from.
  await page.waitForFunction(() => !('beforeRestore' in window))
})

test('the server goes on answering while the whole library is backed up', async () => {
  // The restored settings are the backup's own, whose schedule was due.
  await configure({ autoBackupEnabled: false, localBackupPath: folder })
  await jobEnds()
  let backingUp = true
  const startedAt = performance.now()
  const backup = api.post('/api/backup/local/now', SLOW).then((res) => {
    backingUp = false
    return { status: res.status(), took: performance.now() - startedAt }
  })
  let longest = 0
  while (backingUp) {
    const askedAt = performance.now()
    await api.get('/api/presentation/state')
    longest = Math.max(longest, performance.now() - askedAt)
  }
  const { status, took } = await backup
  expect(status).toBe(200)
  // On the main thread, one answer waited for nearly the whole backup.
  expect(longest).toBeLessThan(took / 3)
})
