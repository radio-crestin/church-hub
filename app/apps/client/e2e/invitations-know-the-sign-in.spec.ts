import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { holdSockets } from './helpers/hold-sockets'
import { lanBaseUrl } from './helpers/lan-address'
import { openAccessLink } from './helpers/lan-device'
import { PublicAppServer } from './helpers/public-app'
import { rawRequest } from './helpers/raw-request'
import { setRemoteAccess } from './helpers/set-remote-access'
import { signedInUser } from './helpers/signed-in-user'
import { SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import { openChurchMenu, signInOnWeb } from './helpers/web-sign-in'

/**
 * After a Google sign-in, invitations never ask to sign in or connect again
 * (CH-386): a window that was already open knows of the sign-in at once,
 * one opened on a phone knows the church is connected (it always said it
 * wasn't), and a sign-in made for the backups alone connects the church
 * together with the first invitation, made on a phone too. Whoever may not
 * manage the users still can't. Opening an invitation on the
 * web, signed in with Google, goes straight in.
 */

const OWNER = { sub: 'google-invite-1', email: 'invite.owner@example.com' }
const GUEST = { sub: 'google-invite-2', email: 'invite.guest@example.com' }
const PHONE = { width: 390, height: 844 }
/** Well under the 30 s at which a window reads the status by itself. */
const AT_ONCE = { timeout: 15_000 }
/**
 * A church's first link waits until its first upload sent its people: with
 * the 26,000 songs of a new database, over 15 s on a busy computer.
 */
const FIRST_LINK = { timeout: 60_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-invite-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-invite-backup-key-secret',
  BACKUP_S3_ENDPOINT: endpoint,
  BACKUP_S3_BUCKET: 'church-hub-backups',
  BACKUP_S3_REGION: 'us-east-1',
  BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
  BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
})

async function signIn(
  request: APIRequestContext,
  path: string,
  data: Record<string, unknown>,
) {
  const started = await request.post(path, { data })
  expect(started.status()).toBe(200)
  expect(await followSignIn((await started.json()).data.authUrl)).toContain(
    'Signed in to Church Hub Cloud',
  )
}

/** Google for the whole of Church Hub Cloud, or to act as the owner only. */
const signInAsOwner = (
  request: APIRequestContext,
  intent: 'connect' | 'manage',
) => signIn(request, '/api/sync/cloud/owner/sign-in', { intent })

const signInForBackups = (request: APIRequestContext) =>
  signIn(request, '/api/backup/cloud/sign-in', {})

/** Off the cloud and signed in to nothing, as a new church. */
async function signOut(request: APIRequestContext) {
  await request.delete('/api/sync/cloud')
  await request.post('/api/sync/cloud/owner/sign-out')
  await request.post('/api/backup/cloud/sign-out', {
    data: { deleteBackups: false },
  })
}

const churchOwner = async (request: APIRequestContext) =>
  (await (await request.get('/api/sync/status')).json()).data.cloud

/** The invitation form, in the window it can be left open in. */
async function openInvitationWindow(page: Page, address = '') {
  await setAppLanguage(page, 'en')
  await page.goto(`${address}/share-screen?standalone=true&kind=access`)
  await expect(page.getByTestId('access-link-name')).toBeVisible({
    timeout: 20_000,
  })
  return page.getByTestId('share-window')
}

test.describe
  .serial('Invitations know the Google sign-in', () => {
    test.setTimeout(120_000)

    const inviteeName = `E2E Invitee ${Date.now()}`
    let inviteeId = 0
    let adminLink = ''
    let adminToken = ''

    /**
     * The church's administrator on a phone, on the church network, with the
     * sign-in a new code gives (the hub's page and the app keep the same).
     */
    async function adminsPhone(browser: Browser) {
      const phone = await browser.newContext({
        viewport: PHONE,
        storageState: { cookies: [], origins: [] },
      })
      const page = await phone.newPage()
      await page.addInitScript(
        (token) => localStorage.setItem('church-hub-user-auth', token),
        adminToken,
      )
      return page
    }

    const invite = (form: ReturnType<Page['getByTestId']>) =>
      form.locator(
        `[data-testid="access-user-option"][data-user-id="${inviteeId}"]`,
      )

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await google.start()
      google.account = OWNER
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
        ...backupEnv(s3.endpoint),
      })
      await signOut(request)
      const created = await request.post('/api/users', {
        data: { name: inviteeName, permissions: ['songs.view'] },
      })
      inviteeId = (await created.json()).data.user.id
      const me = (await (await request.get('/api/auth/me')).json()).data
      const link = await request.post('/api/access-links', {
        data: { userId: me.id, name: 'Phone', networkOnly: true },
      })
      expect(link.status()).toBe(201)
      adminLink = (await link.json()).data.url
      const { data: users } = await (await request.get('/api/users')).json()
      adminToken = (users as { id: number; token: string }[]).find(
        ({ id }) => id === me.id,
      )?.token as string
    })

    test.beforeEach(({ request }) => signOut(request))

    test.afterAll(async ({ request }) => {
      await signOut(request)
      const links = (await (await request.get('/api/access-links')).json()).data
      for (const { id } of links) {
        await request.delete(`/api/access-links/${id}`)
      }
      await request.delete(`/api/users/${inviteeId}`)
      await setRemoteAccess(request, false)
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('windows already open, on the church computer and on a phone, know of the sign-in at once', async ({
      page,
      browser,
      request,
    }) => {
      const here = await openInvitationWindow(page)
      await expect(here.getByTestId('access-link-cloud-off')).toBeVisible()
      const phone = await adminsPhone(browser)
      const there = await openInvitationWindow(phone, lanBaseUrl())
      await expect(there.getByTestId('access-link-cloud-off')).toBeVisible()

      await signInAsOwner(request, 'connect')
      for (const form of [here, there]) {
        await expect(form.getByTestId('access-link-create')).toBeVisible(
          AT_ONCE,
        )
        await expect(form.getByTestId('access-link-cloud-off')).toHaveCount(0)
      }

      // The phone makes one: no question on the way.
      await invite(there).click()
      await there.getByTestId('access-link-create').click()
      await expect(there.getByTestId('access-link-url')).toHaveValue(
        /\/join#/,
        FIRST_LINK,
      )
      await phone.context().close()
    })

    test('a phone that came by the network’s own link makes no invitation: it says to scan a new code', async ({
      browser,
    }) => {
      const phone = await browser.newContext({
        viewport: PHONE,
        storageState: { cookies: [], origins: [] },
      })
      const page = await phone.newPage()
      try {
        await openAccessLink(page, adminLink)
        await setAppLanguage(page, 'en')
        await page.goto(
          `${lanBaseUrl()}/share-screen?standalone=true&kind=access`,
        )
        await expect(page.getByTestId('new-code-note')).toContainText(
          'with a new code from the church computer',
        )
        await expect(page.getByTestId('access-link-create')).toHaveCount(0)
      } finally {
        await phone.close()
      }
    })

    test('a window signed in to before its live connection opens knows of it once it does', async ({
      page,
      request,
    }) => {
      const sockets = await holdSockets(page)
      const form = await openInvitationWindow(page)
      await expect(form.getByTestId('access-link-cloud-off')).toBeVisible()
      await signInAsOwner(request, 'connect')
      sockets.release()
      await expect(form.getByTestId('access-link-create')).toBeVisible()
      await expect(form.getByTestId('access-link-cloud-off')).toHaveCount(0)
    })

    test('signed in for the backups alone: the invitation says it connects the church, and does', async ({
      page,
      request,
    }) => {
      const form = await openInvitationWindow(page)
      await signInForBackups(request)
      await expect(form.getByTestId('cloud-turns-on')).toBeVisible(AT_ONCE)
      await expect(form.getByTestId('access-link-cloud-off')).toHaveCount(0)
      expect(await churchOwner(request)).toBeNull()

      await invite(form).click()
      await form.getByTestId('access-link-create').click()
      await expect(form.getByTestId('access-link-url')).toHaveValue(
        /\/join#/,
        FIRST_LINK,
      )
      expect(await churchOwner(request)).not.toBeNull()
    })

    test('signed in as the owner: the church the invitation connects is theirs, with no second sign-in', async ({
      page,
      request,
    }) => {
      await signInAsOwner(request, 'manage')
      const form = await openInvitationWindow(page)
      await invite(form).click()
      await form.getByTestId('access-link-create').click()
      await expect(form.getByTestId('access-link-url')).toHaveValue(
        /\/join#/,
        FIRST_LINK,
      )
      expect((await churchOwner(request)).ownerEmail).toBe(OWNER.email)
    })

    test('Settings › Phones offers the link at once too, connecting the church with it', async ({
      page,
      request,
    }) => {
      await signInForBackups(request)
      await setAppLanguage(page, 'en')
      await page.goto('/settings/phones')
      await expect(page.getByTestId('cloud-turns-on')).toBeVisible()
      await expect(page.getByTestId('cloud-connect')).toHaveCount(0)
      expect(await churchOwner(request)).toBeNull()
      await page.getByTestId('cloud-device-create').click()
      await expect
        .poll(() => churchOwner(request), { timeout: 30_000 })
        .not.toBeNull()
    })

    test('someone signed in with Google on the web opens an invitation straight, and stays signed in, free to pick another account', async ({
      browser,
      request,
    }) => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
      const phone = await browser.newContext({ viewport: PHONE })
      try {
        await signInAsOwner(request, 'connect')
        const made = await request.post('/api/access-links', {
          data: { userId: inviteeId, name: 'Web' },
        })
        expect(made.status()).toBe(201)
        const { url } = (await made.json()).data

        const page = await phone.newPage()
        google.account = GUEST
        await signInOnWeb(page, publicApp.url)
        await page.goto(url)
        await waitForApp(page)
        // In as the invitation's user, with no question on the way.
        await expect(page.getByTestId('church-menu-panel')).toHaveCount(0)
        await expect
          .poll(
            async () => {
              // The church's people reach the phone through the cloud.
              await request.post('/api/sync/now')
              const me = await pageApi(page, 'GET', '/api/auth/me')
              return (me.json?.data as { name?: string })?.name
            },
            { timeout: 120_000 },
          )
          .toBe(inviteeName)
        const menu = await openChurchMenu(page)
        await expect(menu.getByTestId('church-menu-email')).toHaveText(
          GUEST.email,
        )
        await menu.getByTestId('church-menu-sign-out').click()
        await expect(
          menu.getByTestId('church-menu-sign-in-block'),
        ).toBeVisible()
      } finally {
        google.account = OWNER
        await phone.close()
        await publicApp.stop()
      }
    })

    test('a phone is told where to sign in, and once someone has, is asked nothing: its link connects the church', async ({
      browser,
      request,
    }) => {
      const phone = await adminsPhone(browser)
      const form = await openInvitationWindow(phone, lanBaseUrl())
      const off = form.getByTestId('access-link-cloud-off')
      await expect(off).toContainText('on the church computer')
      await expect(off.getByRole('button')).toHaveCount(1)
      const connect = (body: { serviceUrl?: string }) =>
        phone.evaluate(async (data) => {
          const response = await fetch('/api/sync/cloud', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          })
          return response.status
        }, body)
      expect(await connect({})).toBe(403)

      await signInForBackups(request)
      await expect(form.getByTestId('cloud-turns-on')).toBeVisible(AT_ONCE)
      await expect(off).toHaveCount(0)
      // Where the church's library goes is the church computer's to say.
      expect(await connect({ serviceUrl: service.url })).toBe(403)
      expect(await churchOwner(request)).toBeNull()

      await invite(form).click()
      await form.getByTestId('access-link-create').click()
      await expect(form.getByTestId('access-link-url')).toHaveValue(
        /\/join#/,
        FIRST_LINK,
      )
      expect(await churchOwner(request)).not.toBeNull()
      await phone.context().close()
    })

    test('without users.edit nobody connects the church, without users.view nobody reads whether it is; what is refused wakes no window', async ({
      page,
      request,
      baseURL,
    }) => {
      const url = baseURL as string
      let told = 0
      page.on('websocket', (socket) =>
        socket.on('framereceived', ({ payload }) => {
          if (String(payload).includes('"cloud_account_changed"')) told++
        }),
      )
      const form = await openInvitationWindow(page)
      await expect(form.getByTestId('access-link-cloud-off')).toBeVisible()

      const as = async (permissions: string[]) => {
        const Cookie = `user_auth=${await signedInUser(request, url, permissions)}`
        return (method: string, path: string) =>
          rawRequest(url, path, {
            method,
            headers: { Cookie, 'Content-Type': 'application/json' },
            ...(method === 'POST' && { body: '{}' }),
          })
      }
      const outsider = await as(['settings.view', 'songs.view'])
      const viewer = await as(['settings.view', 'users.view'])
      const refused = async (send: typeof outsider) => {
        for (const path of ['', '/sign-out', '/keep', '/owner/sign-out']) {
          const answer = await send('POST', `/api/sync/cloud${path}`)
          expect(answer.status, path).toBe(403)
        }
      }
      await refused(outsider)
      await refused(viewer)

      await signInForBackups(request)
      await expect(form.getByTestId('cloud-turns-on')).toBeVisible(AT_ONCE)
      expect(told).toBe(1)
      await refused(viewer)
      const connection = '/api/sync/cloud/connection'
      expect((await outsider('GET', connection)).status).toBe(403)
      expect(JSON.parse((await viewer('GET', connection)).body).data).toEqual({
        connected: false,
        signedIn: true,
        canConnect: false,
      })
      expect(await churchOwner(request)).toBeNull()
    })
  })
