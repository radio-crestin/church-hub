import { type APIRequestContext, devices, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { postHogRequests, scriptsLoaded } from './helpers/page-scripts'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * A church's page on the web app (`<web app>/<slug>`): nothing is public
 * until it is given something in Settings › Users › Church page;
 * then anyone reads its chosen songs (only the chosen categories) and
 * programs, and taking them back empties the page at once. Against the
 * self-hosted backend, Google and the bucket stood in for.
 */

const OWNER = { sub: 'google-page-owner', email: 'page.owner@example.com' }
const MEMBER = { sub: 'google-page-member', email: 'page.member@example.com' }
const STRANGER = { sub: 'google-page-stranger', email: 'nobody@example.com' }
const OTHER_OWNER = {
  sub: 'google-page-other',
  email: 'other.owner@example.com',
}
const CHURCH = { name: 'Biserica Harul', city: 'Cluj-Napoca', country: 'RO' }
const SLUG = 'harul-cluj-napoca'
const RUN = Date.now()
const PUBLIC_SONG = `E2E Public Hymn ${RUN}`
const PRIVATE_SONG = `E2E Private Hymn ${RUN}`
const PROGRAM = `E2E Sunday ${RUN}`

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function json(response: Promise<{ json(): Promise<unknown> }>) {
  return ((await (await response).json()) as { data: Record<string, unknown> })
    .data
}

/** A church's public page, as anyone reads it by its slug. */
async function publicPage(slug: string) {
  const response = await fetch(`${service.url}/sync/public/churches/${slug}`)
  return { status: response.status, body: await response.json() }
}

/** Another owner's church, holding `slug`. */
async function otherChurchWithSlug(slug: string) {
  const ticket = mintOwnerTicket(OTHER_OWNER)
  const registered = await fetch(`${service.url}/sync/churches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Other PC', ownerTicket: ticket }),
  })
  const { churchId } = await registered.json()
  const named = await fetch(
    `${service.url}/sync/owner/churches/${churchId}/profile`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${ticket}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Betel',
        city: 'Cluj-Napoca',
        country: 'RO',
        slug,
      }),
    },
  )
  expect(named.status).toBe(200)
}

/** Signs the owner in to connect, naming the church, as the browser would. */
async function connectNamed(request: APIRequestContext) {
  const started = await request.post('/api/sync/cloud/owner/sign-in', {
    data: { intent: 'connect', profile: CHURCH },
  })
  expect(started.status()).toBe(200)
  await followSignIn((await started.json()).data.authUrl)
  await expect
    .poll(
      async () => {
        const status = await json(request.get('/api/sync/status'))
        return (status.cloud as { profile?: { slug: string } } | null)?.profile
          ?.slug
      },
      { timeout: 60_000 },
    )
    .toBe(SLUG)
}

test.describe
  .serial('A church page and its Church page card', () => {
    test.setTimeout(240_000)
    const created = {
      songs: [] as number[],
      categories: [] as number[],
      programs: [] as number[],
      shares: [] as number[],
      users: [] as number[],
    }

    test.beforeAll(async ({ request }) => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      google.account = OWNER
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
      await request.post('/api/sync/cloud/owner/sign-out')
      await request.delete('/api/sync/cloud')
      await request.put('/api/public-page', {
        data: { songs: null, programIds: [] },
      })

      const category = await json(
        request.post('/api/categories', {
          data: { name: `E2E Public ${RUN}` },
        }),
      )
      created.categories.push(category.id as number)
      for (const [title, categoryId] of [
        [PUBLIC_SONG, category.id],
        [PRIVATE_SONG, null],
      ] as const) {
        const song = await json(
          request.post('/api/songs', {
            data: {
              title,
              categoryId,
              slides: [
                { content: `<p>${title} words</p>`, sortOrder: 0, label: 'V1' },
              ],
            },
          }),
        )
        created.songs.push(song.id as number)
      }
      const program = await json(
        request.post('/api/schedules', {
          data: { title: PROGRAM, automation: { autoplayByText: false } },
        }),
      )
      created.programs.push(program.id as number)
      await request.post(`/api/schedules/${program.id}/items`, {
        data: { songId: created.songs[0] },
      })
    })

    test.afterAll(async ({ request }) => {
      try {
        await request.put('/api/public-page', {
          data: { songs: null, programIds: [] },
        })
        for (const id of created.users) await request.delete(`/api/users/${id}`)
        for (const id of created.shares)
          await request.delete(`/api/song-sources/shares/${id}`)
        for (const id of created.programs)
          await request.delete(`/api/schedules/${id}`)
        for (const id of created.songs) await request.delete(`/api/songs/${id}`)
        for (const id of created.categories)
          await request.delete(`/api/categories/${id}`)
        await request.post('/api/sync/cloud/owner/sign-out')
        await request.delete('/api/sync/cloud')
      } finally {
        await publicApp.stop()
        await service.dispose()
        await google.stop()
        await s3.stop()
      }
    })

    test('a named church’s page shows nothing by default; Settings › Users › Church page publishes a category’s songs and a program for anyone to read, and taking it back empties it at once', async ({
      browser,
      request,
      page,
    }) => {
      await test.step('a named church has a page; nothing is public by default', async () => {
        await connectNamed(request)
        const visitor = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const toPostHog = postHogRequests(visitor)
        const page = await visitor.newPage()
        await page.goto(`${publicApp.url}/${SLUG}`)
        await expect(page.getByTestId('church-name')).toHaveText(CHURCH.name)
        await expect(page.getByTestId('church-place')).toContainText(
          'Cluj-Napoca, Romania',
        )
        // The page's own code: not the app, the sign-in's or PostHog.
        const notNeeded = await Promise.all(
          [
            'router',
            'src/features/public-app/service/startWebApp.ts',
            'src/features/public-app/service/signInFromChurchPage.ts',
            // PostHog, by the one module that loads it, whatever its files are called
            'src/features/analytics/services/postHogModule.ts',
          ].map((chunk) => publicApp.chunkPath(chunk)),
        )
        const { paths } = await scriptsLoaded(page)
        expect(paths.filter((path) => notNeeded.includes(path))).toEqual([])
        expect(toPostHog).toEqual([])
        await expect(page.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'church.nothingPublic',
        )
        await expect(page).toHaveTitle(`${CHURCH.name} · ${CHURCH.city}`)
        await visitor.close()
      })
      await test.step('Settings › Users › Church page publishes songs of a category and a program; anyone reads them', async () => {
        await setAppLanguage(page, 'en')
        await page.goto('/settings/users')
        const card = page.getByTestId('church-page-card')
        await expect(
          card.getByRole('heading', { name: 'Church page' }),
        ).toBeVisible()
        await expect(card).toContainText(
          "What anyone can see on your church's web page, without signing in.",
        )
        await expect(card.getByTestId('church-page-card-page')).toHaveText(
          `${publicApp.url}/${SLUG}`,
        )
        await expect(
          card.getByTestId('church-page-card-summary'),
        ).toContainText('Nothing published yet.')
        await card.getByTestId('church-page-card-edit').click()
        const editor = card.getByTestId('public-access-editor')
        await editor.getByText('Anyone can read the songs').click()
        await editor.getByTestId('public-songs-categories').check()
        await editor.getByText(`E2E Public ${RUN}`).click()
        await editor.getByText(PROGRAM).click()
        await editor.getByTestId('public-access-save').click()
        await expect(
          card.getByTestId('church-page-card-summary'),
        ).toContainText('Songs in 1 category · 1 presentation')
        // The songs go out as a share, in the background.
        await expect
          .poll(
            async () => (await json(request.get('/api/public-page'))).songCount,
            {
              timeout: 60_000,
            },
          )
          .toBe(1)

        const visitor = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const visit = await visitor.newPage()
        const songs = visit.getByTestId('church-song')
        // The page lists the share once its upload is done.
        await expect(async () => {
          await visit.goto(`${publicApp.url}/${SLUG}`)
          await expect(songs).toHaveCount(1, { timeout: 2_000 })
        }).toPass({ timeout: 60_000 })
        await expect(songs).toHaveText(PUBLIC_SONG)
        await visit.getByTestId('church-song-search').fill('private')
        await expect(songs).toHaveCount(0)
        await visit.getByTestId('church-song-search').fill('public hymn')
        await songs.first().click()
        const view = visit.getByTestId('church-song-view')
        await expect(view.getByRole('heading', { level: 2 })).toHaveText(
          PUBLIC_SONG,
        )
        await expect(view.getByTestId('church-song-verse')).toContainText(
          'Verse 1',
        )
        await expect(view.getByTestId('church-song-verse')).toContainText(
          `${PUBLIC_SONG} words`,
        )
        expect(visit.url()).toContain('?song=')
        await visit.goBack()
        await visit.getByTestId('church-tab-programs').click()
        const program = visit.getByTestId('church-program')
        await expect(program).toContainText(PROGRAM)
        await expect(program).toContainText(PUBLIC_SONG)
        await visitor.close()
      })
      await test.step('taking it back empties the page at once', async () => {
        const saved = await request.put('/api/public-page', {
          data: { songs: null, programIds: [] },
        })
        expect(saved.status()).toBe(200)
        const visitor = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const page = await visitor.newPage()
        await page.goto(`${publicApp.url}/${SLUG}`)
        await expect(page.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'church.nothingPublic',
        )
        await visitor.close()
      })
    })

    test('a song shared by link lives under the church page and shows nothing once stopped; a user signs in from the church page with their permissions, a stranger gets no church; a taken address offers a free one', async ({
      browser,
      page,
      request,
    }) => {
      await test.step('a song shared by link lives under the church page; its old address moves there', async () => {
        const shared = await json(
          request.post(`/api/song-links/${created.songs[0]}`),
        )
        const url = shared.url as string
        expect(url).toMatch(
          new RegExp(`^${publicApp.url}/${SLUG}/song/[0-9a-f]{32}\\?s=`),
        )
        const linkId = url.match(/song\/([0-9a-f]{32})/)?.[1] as string

        const visitor = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const page = await visitor.newPage()
        await page.goto(url)
        await expect(
          page.getByTestId('shared-song').getByRole('heading', { level: 1 }),
        ).toHaveText(PUBLIC_SONG)

        // A link handed out before the church was named still opens, under it.
        const service = encodeURIComponent(
          new URL(url).searchParams.get('s') ?? '',
        )
        await page.goto(`${publicApp.url}/song/${linkId}?s=${service}`)
        await expect(
          page.getByTestId('shared-song').getByRole('heading', { level: 1 }),
        ).toHaveText(PUBLIC_SONG)
        expect(new URL(page.url()).pathname).toBe(`/${SLUG}/song/${linkId}`)

        // Stopped, the link shows nothing any more.
        await request.delete(`/api/song-links/${created.songs[0]}`)
        await page.goto(url)
        await expect(page.getByTestId('session-notice')).toHaveAttribute(
          'data-notice',
          'song.notFound',
        )
        await visitor.close()
      })
      await test.step('a user signs in on the church page with Google and gets the app with their permissions', async () => {
        const user = await request.post('/api/users', {
          data: {
            name: 'E2E Member',
            email: ' Page.Member@Example.com ',
            permissions: ['songs.view', 'programs.view'],
          },
        })
        expect(user.ok()).toBe(true)
        const created_user = (await user.json()).data.user
        created.users.push(created_user.id)
        expect(created_user.email).toBe(MEMBER.email)
        // The user (and its email) reaches the sync service.
        await expect
          .poll(
            async () => {
              await request.post('/api/sync/now')
              return (await json(request.get('/api/sync/status'))).pendingCount
            },
            { timeout: 90_000, intervals: [500, 1000, 2000] },
          )
          .toBe(0)

        // Someone whose email is on no user is told so.
        google.account = STRANGER
        const stranger = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const nobody = await stranger.newPage()
        await nobody.goto(`${publicApp.url}/${SLUG}`)
        await nobody.getByTestId('church-sign-in').click()
        // Back in the app, its church menu says the account is in no church.
        await expect(nobody.getByTestId('church-menu-empty')).toBeVisible({
          timeout: 150_000,
        })
        await expect(nobody.getByTestId('church-menu-email')).toHaveText(
          STRANGER.email,
        )
        expect(nobody.url()).not.toMatch(/nonce|ticket/)
        await stranger.close()

        google.account = MEMBER
        const visitor = await browser.newContext({
          ...devices['Pixel 7'],
          locale: 'en-US',
        })
        const page = await visitor.newPage()
        await page.goto(`${publicApp.url}/${SLUG}`)
        await page.getByTestId('church-sign-in').click()
        await waitForApp(page)
        const me = await pageApi(page, 'GET', '/api/auth/me')
        expect(JSON.stringify(me.json)).toContain('E2E Member')
        // The browser is a device of the church now: its page offers the app.
        await page.goto(`${publicApp.url}/${SLUG}`)
        await expect(page.getByTestId('church-open-app')).toBeVisible()
        await visitor.close()
        google.account = OWNER
      })
      await test.step('a taken address offers a free one; the old address leads to the new', async () => {
        await otherChurchWithSlug('harul-din-cluj')
        await page.goto('/settings/cloud')
        await page
          .getByTestId('church-profile')
          .getByTestId('church-profile-edit')
          .click()
        const form = page.getByTestId('church-profile-form')
        await form.getByTestId('church-profile-slug').fill('harul-din-cluj')
        await form.getByTestId('church-profile-save').click()
        const taken = form.getByTestId('church-profile-taken')
        await expect(taken).toBeVisible()
        await taken.getByRole('button', { name: /harul-din-cluj-2/ }).click()
        await expect(form.getByTestId('church-profile-slug')).toHaveValue(
          'harul-din-cluj-2',
        )
        await form.getByTestId('church-profile-save').click()
        await expect(page.getByTestId('church-page-url')).toHaveText(
          /\/harul-din-cluj-2$/,
        )
        expect((await publicPage(SLUG)).body.slug).toBe('harul-din-cluj-2')
        // The other church keeps its address.
        expect((await publicPage('harul-din-cluj')).body.name).toBe('Betel')
      })
    })
  })
