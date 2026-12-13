import {
  type Browser,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import {
  openChurchMenu,
  openFromChurchMenu,
  signInAndOpen,
  signInOnWeb,
} from './helpers/web-sign-in'

/**
 * The web app in several tabs of one browser at once (the church PC off):
 * one tab runs the church's server, the others use it, every tab working
 * and showing what the others do, live. When the tab running it closes,
 * another takes it over, without a reload or an error; on a phone, the tab
 * the user looks at takes it over from a hidden one. Tabs of different
 * churches each run their own. A database kept before each church had a
 * pool of its own opens as it was. Against the self-hosted backend, Google
 * and the bucket stood in for.
 */

const ACCOUNT = { sub: 'google-tabs-user', email: 'tabs.user@example.com' }
const RUN = Date.now()
const GRACE = { name: `E2E Tabs Grace ${RUN}`, city: 'Arad' }
const HOPE = { name: `E2E Tabs Hope ${RUN}`, city: 'Cluj' }
const DESKTOP = { viewport: { width: 1280, height: 860 }, locale: 'en-US' }
const OTHER_TAB_CARD = /already open in another tab|deja deschis/i

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** Each founded church's id, by its slug. */
const churchIds = new Map<string, string>()

/** A church the account founds on the hub (named, so it has an address). */
async function found(church: typeof GRACE): Promise<string> {
  const response = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket(ACCOUNT)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...church, country: 'RO', userName: 'E2E Elder' }),
  })
  expect(response.status).toBe(201)
  const { slug, churchId } = (await response.json()) as {
    slug: string
    churchId: string
  }
  churchIds.set(slug, churchId)
  return slug
}

/** Signs in from the church menu in a new tab of `context` and opens the church `name`. */
async function openFromLogin(context: BrowserContext, name: string) {
  google.account = ACCOUNT
  const page = await context.newPage()
  await signInAndOpen(page, publicApp.url, name)
  return page
}

/** Another tab of `context` at the church's address. */
async function openTab(context: BrowserContext, slug: string, route = 'songs') {
  const page = await context.newPage()
  await page.goto(`${publicApp.url}/${slug}/${route}`)
  await waitForApp(page)
  await expect(page.getByText(OTHER_TAB_CARD)).toHaveCount(0)
  return page
}

/** Goes to another of the account's churches with the sidebar's church menu. */
async function switchTo(page: Page, slug: string, name: string) {
  await openFromChurchMenu(page, name)
  await expect(page).toHaveURL(new RegExp(`/${slug}/`))
}

/** Whether this tab runs a server of this browser (holds a database's lock). */
function runsServer(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const probe = `e2e-probe-${Math.random()}`
    await new Promise<void>((held) => {
      void navigator.locks.request(probe, () => {
        held()
        return new Promise(() => {})
      })
    })
    const held = (await navigator.locks.query()).held ?? []
    const me = held.find((lock) => lock.name === probe)?.clientId
    return held.some(
      (lock) =>
        lock.name?.startsWith('church-hub-server:') && lock.clientId === me,
    )
  })
}

/** Whether a tab of an older version, opened now, would get the old pool (its lock alone). */
const olderTabWouldRun = (page: Page) =>
  page.evaluate(() =>
    navigator.locks.request(
      'church-hub-browser-server',
      { ifAvailable: true },
      (lock) => lock !== null,
    ),
  )

/** The leaders' locks held in the app's origin: each server's worker holds one. */
const leaderLocks = (page: Page) =>
  page.evaluate(async () =>
    ((await navigator.locks.query()).held ?? [])
      .map((lock) => lock.name ?? '')
      .filter((name) => name.startsWith('church-hub-leader:')),
  )

/**
 * Resolves once a tab's server listens for the others (its worker holds
 * its leader's lock), one not among `before`: a server already running
 * (a guest's, on the page before) is no sign of the one awaited.
 */
const serverListening = (page: Page, before: string[] = []) =>
  page.evaluate(async (before) => {
    for (;;) {
      const held = (await navigator.locks.query()).held ?? []
      const listening = held.some(
        (lock) =>
          lock.name?.startsWith('church-hub-leader:') &&
          !before.includes(lock.name),
      )
      if (listening) return
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
  }, before)

interface TabMessages {
  /** What the page posted to the church's tabs. */
  posted: string[]
  /** The sessions the server welcomed the page to, one per welcome. */
  welcomed: string[]
}

/** Records, from its next load, what `page` says and hears on the church's tabs channel. */
function recordTabMessages(page: Page, churchId: string) {
  return page.addInitScript((name) => {
    const seen: TabMessages = { posted: [], welcomed: [] }
    ;(window as unknown as { e2eTabs: TabMessages }).e2eTabs = seen
    const post = BroadcastChannel.prototype.postMessage
    BroadcastChannel.prototype.postMessage = function (message) {
      if (this.name === name) seen.posted.push(message?.type)
      return post.call(this, message)
    }
    new BroadcastChannel(name).onmessage = (event) => {
      if (event.data?.type === 'welcome') seen.welcomed.push(event.data.session)
    }
  }, `church-hub-tabs:church-${churchId}`)
}

const tabMessages = (page: Page) =>
  page.evaluate(() => (window as unknown as { e2eTabs: TabMessages }).e2eTabs)

/**
 * Holds the server's worker in `page` still for `ms`, as a phone does a
 * tab in the background with its worker; resolves when it runs again.
 */
function holdServerStill(page: Page, ms: number): Promise<void> {
  const worker = page
    .workers()
    .find((candidate) => candidate.url().includes('browserServer'))
  if (!worker) throw new Error('This tab runs no server worker')
  return worker.evaluate((ms) => {
    const until = Date.now() + ms
    while (Date.now() < until) {
      // Nothing runs on the worker meanwhile.
    }
  }, ms)
}

/** Copies a pool's files into another (OPFS), as one origin's storage. */
function copyPool(page: Page, from: string, to: string) {
  return page.evaluate(
    async ({ from, to }) => {
      const root = await navigator.storage.getDirectory()
      const source = await (
        await root.getDirectoryHandle(from)
      ).getDirectoryHandle('.opaque')
      const target = await (
        await root.getDirectoryHandle(to, { create: true })
      ).getDirectoryHandle('.opaque', { create: true })
      for await (const [name, handle] of (
        source as unknown as {
          entries(): AsyncIterable<[string, FileSystemFileHandle]>
        }
      ).entries()) {
        const bytes = await (await handle.getFile()).arrayBuffer()
        const copy = await (
          await target.getFileHandle(`${from}-${name}`, { create: true })
        ).createWritable()
        await copy.write(bytes)
        await copy.close()
      }
    },
    { from, to },
  )
}

/** Deletes a pool, once the closed tab's worker lets its files go. */
function removePool(page: Page, pool: string) {
  return page.evaluate(async (pool) => {
    const root = await navigator.storage.getDirectory()
    const deadline = Date.now() + 15_000
    for (;;) {
      try {
        await root.removeEntry(pool, { recursive: true })
        return
      } catch (error) {
        if ((error as DOMException).name === 'NotFoundError') return
        if (Date.now() > deadline) throw error
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
    }
  }, pool)
}

/** Marks the page, to tell later that it never reloaded. */
const markPage = (page: Page) =>
  page.evaluate(() => {
    ;(window as unknown as { e2eTabMark: boolean }).e2eTabMark = true
  })
const stillMarked = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { e2eTabMark?: boolean }).e2eTabMark === true,
  )

async function createSong(page: Page, title: string, verse: string) {
  const song = await pageApi(page, 'POST', '/api/songs', {
    title,
    slides: [{ content: `<p>${verse}</p>`, sortOrder: 0 }],
  })
  expect(song.status, JSON.stringify(song.json)).toBe(201)
  return (song.json?.data as { id: number }).id
}

const songTitle = async (page: Page, id: number) =>
  (
    (await pageApi(page, 'GET', `/api/songs/${id}`)).json?.data as {
      title?: string
    } | null
  )?.title

async function present(page: Page, songId: number) {
  const shown = await pageApi(
    page,
    'POST',
    '/api/presentation/temporary-song',
    {
      songId,
      slideIndex: 0,
    },
  )
  expect(shown.status, JSON.stringify(shown.json)).toBe(200)
}

/** Since the page's navigation, when its app showed (markStep's mark). */
const appShownMs = (page: Page) =>
  page.evaluate(
    () =>
      performance.getEntriesByName('church-hub:app-loaded')[0]?.startTime ?? -1,
  )

async function newContext(browser: Browser, options = DESKTOP) {
  return browser.newContext(options)
}

test.describe
  .serial('The web app in several tabs, sharing one church server', () => {
    test.setTimeout(300_000)
    let grace = ''
    let hope = ''

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      grace = await found(GRACE)
      hope = await found(HOPE)
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('two and three tabs of one church all work, and an edit in one shows in the others', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      const second = await openTab(context, grace)
      const third = await openTab(context, grace)

      // One tab runs the church's server; the others use it.
      expect(await runsServer(first)).toBe(true)
      expect(await runsServer(second)).toBe(false)
      expect(await runsServer(third)).toBe(false)
      // A tab of an older version opened now is refused the old pool.
      expect(await olderTabWouldRun(second)).toBe(false)

      // Each works, on the one database: a song made in one is in all.
      const title = `E2E Tabs Song ${RUN}`
      const songId = await createSong(third, title, 'Made in the third tab')
      for (const page of [first, second, third]) {
        expect(await songTitle(page, songId)).toBe(title)
      }

      // An edit in one tab shows in another's page, live.
      await second.goto(`${publicApp.url}/${grace}/songs/${songId}`)
      await waitForApp(second)
      await expect(second.getByText(title).first()).toBeVisible()
      const renamed = `${title} renamed`
      const edited = await pageApi(first, 'POST', '/api/songs', {
        id: songId,
        title: renamed,
        slides: [{ content: '<p>Made in the third tab</p>', sortOrder: 0 }],
      })
      expect(edited.status, JSON.stringify(edited.json)).toBe(200)
      await expect(second.getByText(renamed).first()).toBeVisible({
        timeout: 15_000,
      })
      await context.close()
    })

    test('presenting from one tab shows in the other', async ({ browser }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      const second = await openTab(context, grace, 'present')

      const verse = `Presented from the first tab ${RUN}`
      await present(
        first,
        await createSong(first, `E2E Tabs Live ${RUN}`, verse),
      )
      await expect(
        second.getByText(verse).filter({ visible: true }).first(),
      ).toBeVisible({
        timeout: 15_000,
      })
      await context.close()
    })

    test('the tab running the server closes: the others keep working, without a reload', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      const second = await openTab(context, grace, 'present')
      const third = await openTab(context, grace)
      const title = `E2E Tabs Before ${RUN}`
      const songId = await createSong(first, title, 'Kept across the takeover')
      await markPage(second)
      await markPage(third)

      await first.close()
      // The next tab in line runs the server now, on the same database.
      await expect
        .poll(() => runsServer(second), { timeout: 30_000 })
        .toBe(true)
      expect(await songTitle(second, songId)).toBe(title)
      await expect.poll(() => songTitle(third, songId)).toBe(title)
      expect(await stillMarked(second)).toBe(true)
      expect(await stillMarked(third)).toBe(true)
      await expect(second.getByText(OTHER_TAB_CARD)).toHaveCount(0)

      // Still live between them: presenting from the third shows in the second.
      const verse = `Presented after the takeover ${RUN}`
      await present(
        third,
        await createSong(third, `E2E Tabs After ${RUN}`, verse),
      )
      await expect(
        second.getByText(verse).filter({ visible: true }).first(),
      ).toBeVisible({
        timeout: 15_000,
      })
      // A tab opened now uses it too.
      const fourth = await openTab(context, grace)
      expect(await runsServer(fourth)).toBe(false)
      expect(await songTitle(fourth, songId)).toBe(title)
      await context.close()
    })

    test('tabs of different churches each run their own', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      // Hope kept in this browser too, then the first back on Grace.
      await switchTo(first, hope, HOPE.name)
      await switchTo(first, grace, GRACE.name)
      const second = await openTab(context, hope)
      await expect(first.getByTestId('church-menu-name')).toHaveText(GRACE.name)
      await expect(second.getByTestId('church-menu-name')).toHaveText(HOPE.name)
      expect(await runsServer(first)).toBe(true)
      expect(await runsServer(second)).toBe(true)

      const title = `E2E Tabs Hope Only ${RUN}`
      const songId = await createSong(second, title, 'Only in Hope')
      expect(await songTitle(second, songId)).toBe(title)
      expect(await songTitle(first, songId)).not.toBe(title)

      // A third tab, on Grace, uses the first's.
      const third = await openTab(context, grace)
      expect(await runsServer(third)).toBe(false)
      await expect(third.getByTestId('church-menu-name')).toHaveText(GRACE.name)
      expect(await songTitle(third, songId)).not.toBe(title)
      await context.close()
    })

    test('timing: a tab using the server shows the app about as fast as the one running it', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      // The church's database is kept already: both open from it.
      const setup = await openFromLogin(context, GRACE.name)
      await setup.close()
      const leader = await openTab(context, grace)
      const follower = await openTab(context, grace)
      expect(await runsServer(leader)).toBe(true)
      const leaderMs = await appShownMs(leader)
      const followerMs = await appShownMs(follower)
      const shown = `running the server ${Math.round(leaderMs)} ms, using another tab's ${Math.round(followerMs)} ms`
      test.info().annotations.push({ type: 'app shown', description: shown })
      process.stdout.write(`[multi-tab] app shown: ${shown}\n`)
      expect(followerMs).toBeGreaterThan(0)
      expect(followerMs).toBeLessThan(leaderMs + 1500)
      await context.close()
    })

    test('on a phone, the tab the user looks at takes the server over from a hidden one', async ({
      browser,
    }) => {
      const context = await newContext(browser, {
        ...devices['Pixel 7'],
        locale: 'en-US',
      })
      const first = await openFromLogin(context, GRACE.name)
      const second = await openTab(context, grace)
      expect(await runsServer(first)).toBe(true)
      await markPage(first)
      await markPage(second)

      // The first goes to the background; the second comes to the front.
      await first.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => 'hidden',
        })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await second.evaluate(() =>
        document.dispatchEvent(new Event('visibilitychange')),
      )
      await expect
        .poll(() => runsServer(second), { timeout: 30_000 })
        .toBe(true)
      expect(await runsServer(first)).toBe(false)

      // Both keep working, neither reloaded: the hidden one uses the other's.
      const title = `E2E Tabs Phone ${RUN}`
      const songId = await createSong(second, title, 'Made on the phone')
      await expect.poll(() => songTitle(first, songId)).toBe(title)
      expect(await stillMarked(first)).toBe(true)
      expect(await stillMarked(second)).toBe(true)
      await context.close()
    })

    test('a tab opened while the first is still starting works too', async ({
      browser,
    }) => {
      // A browser that never opened Hope: the first tab's start is a first one.
      const context = await newContext(browser)
      google.account = ACCOUNT
      const first = await context.newPage()
      await signInOnWeb(first, publicApp.url)
      const menu = await openChurchMenu(first)
      // The guest's server, which the first tab runs until it opens Hope.
      const guestServer = await leaderLocks(first)
      await menu
        .getByTestId('church-menu-church')
        .filter({ hasText: HOPE.name })
        .click()
      const second = await context.newPage()
      await recordTabMessages(second, churchIds.get(hope) ?? '-')
      // A plain file of the app's origin, to see its locks from.
      await second.goto(`${publicApp.url}/favicon.ico`)
      await serverListening(second, guestServer)

      // The first's server held still mid-start, until the second (Hope
      // kept in this browser now) asked it for a session.
      let asked = false
      const holding = (async () => {
        while (!asked) await holdServerStill(first, 250)
      })()
      await second.goto(`${publicApp.url}/${hope}/songs`)
      await expect
        .poll(async () => (await tabMessages(second)).posted)
        .toContain('hello')
      asked = true
      await holding

      await waitForApp(second)
      await waitForApp(first)
      expect(await runsServer(first)).toBe(true)
      expect(await runsServer(second)).toBe(false)
      // Asked during the start and again once the server was ready: both
      // answered with the one session, what it asked between kept.
      const { welcomed } = await tabMessages(second)
      expect(welcomed).toHaveLength(2)
      expect(new Set(welcomed).size).toBe(1)

      // The second's session holds: one request after another, both ways.
      const title = `E2E Tabs Early ${RUN}`
      const songId = await createSong(second, title, 'Opened early')
      for (let i = 0; i < 3; i++) {
        expect(await songTitle(second, songId)).toBe(title)
      }
      expect(await songTitle(first, songId)).toBe(title)
      await context.close()
    })

    test('the server’s tab asleep: the other tab says so, then goes on once it wakes', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      const second = await openTab(context, grace)
      await expect(second.getByTestId('server-tab-asleep')).toHaveCount(0)

      const asleep = holdServerStill(first, 15_000)
      await expect(second.getByTestId('server-tab-asleep')).toBeVisible({
        timeout: 14_000,
      })
      // What it asks meanwhile waits for the server, and gets its answer.
      const title = `E2E Tabs Asleep ${RUN}`
      const made = pageApi(second, 'POST', '/api/songs', {
        title,
        slides: [{ content: '<p>Asked while asleep</p>', sortOrder: 0 }],
      })
      await asleep
      expect((await made).status).toBe(201)
      await expect(second.getByTestId('server-tab-asleep')).toHaveCount(0, {
        timeout: 20_000,
      })
      await context.close()
    })

    test('a guest’s slide stays on the screens when the server moves to another tab', async ({
      browser,
    }) => {
      // No church: the guest's server, shared the same way.
      const context = await newContext(browser)
      const first = await context.newPage()
      await first.goto(publicApp.url)
      await waitForApp(first)
      const second = await context.newPage()
      await second.goto(publicApp.url)
      await waitForApp(second)
      expect(await runsServer(first)).toBe(true)

      const title = `E2E Tabs Guest ${RUN}`
      await present(first, await createSong(first, title, 'A guest’s slide'))
      await first.close()
      await expect
        .poll(() => runsServer(second), { timeout: 30_000 })
        .toBe(true)
      const state = await pageApi(second, 'GET', '/api/presentation/state')
      expect(
        (
          state.json?.data as {
            temporaryContent: { data: { title?: string } } | null
          }
        ).temporaryContent?.data.title,
      ).toBe(title)
      await context.close()
    })

    test('churches kept in the shared pool of before open as they were, two at once; an older tab holding it gets an honest notice', async ({
      browser,
    }) => {
      const context = await newContext(browser)
      const first = await openFromLogin(context, GRACE.name)
      // Hope kept in this browser too.
      await switchTo(first, hope, HOPE.name)
      await switchTo(first, grace, GRACE.name)
      const title = `E2E Tabs Kept ${RUN}`
      const songId = await createSong(first, title, 'Kept before the move')
      await first.close()

      // As an older version kept them: both databases in the one pool.
      const files = await context.newPage()
      // A plain file of the app's origin: its OPFS, without the app running.
      await files.goto(`${publicApp.url}/favicon.ico`)
      for (const slug of [grace, hope]) {
        const pool = `.church-hub-church-${churchIds.get(slug)}`
        await copyPool(files, pool, '.church-hub')
        await removePool(files, pool)
      }

      // A tab of an older version runs that pool: the notice, not reported.
      await files.evaluate(
        () =>
          new Promise<void>((held) => {
            void navigator.locks.request('church-hub-browser-server', () => {
              held()
              return new Promise(() => {})
            })
          }),
      )
      const blocked = await context.newPage()
      await blocked.goto(`${publicApp.url}/${grace}/songs`)
      await expect(blocked.getByText(OTHER_TAB_CARD)).toBeVisible({
        timeout: 60_000,
      })
      await expect(blocked.locator('#loading-reported')).toHaveText('')
      await blocked.close()
      await files.close()

      // That tab gone, both churches open at once (a restored session),
      // each moving its database out of the old pool in turn.
      const [gracePage, hopePage] = await Promise.all([
        context.newPage(),
        context.newPage(),
      ])
      await Promise.all([
        gracePage.goto(`${publicApp.url}/${grace}/songs`),
        hopePage.goto(`${publicApp.url}/${hope}/songs`),
      ])
      await Promise.all([waitForApp(gracePage), waitForApp(hopePage)])
      for (const page of [gracePage, hopePage]) {
        await expect(page.getByText(OTHER_TAB_CARD)).toHaveCount(0)
        expect(await runsServer(page)).toBe(true)
      }
      expect(await songTitle(gracePage, songId)).toBe(title)
      await expect(hopePage.getByTestId('church-menu-name')).toHaveText(
        HOPE.name,
      )
      const sharedPoolLeft = await gracePage.evaluate(async () => {
        const root = await navigator.storage.getDirectory()
        return root.getDirectoryHandle('.church-hub').then(
          () => true,
          () => false,
        )
      })
      expect(sharedPoolLeft).toBe(false)
      await context.close()
    })
  })
