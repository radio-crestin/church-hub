import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'

/**
 * A church's name, city, country and page address (its slug) on Church Hub
 * Cloud: a church connected before profiles existed is asked for them once,
 * on the Church Hub Cloud card, without blocking anything; the owner
 * changes the address later, is offered a free one when another church
 * has it, and the old address keeps leading to the church. Against the
 * self-hosted backend with Google and the bucket stood in for.
 */

const OWNER = {
  sub: 'google-profile-owner',
  email: 'profile.owner@example.com',
}
const OTHER_OWNER = {
  sub: 'google-profile-other',
  email: 'other.owner@example.com',
}
/** Turning cloud sync on uploads the suite's whole library: slow. */
const SLOW = { timeout: 60_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()

async function signOutEverywhere(request: APIRequestContext) {
  await request.post('/api/sync/cloud/owner/sign-out')
  await request.delete('/api/sync/cloud')
}

/** Signs the owner in the way the browser would, without a page. */
async function signInByRedirects(
  request: APIRequestContext,
  intent: 'connect' | 'manage',
) {
  const started = await request.post('/api/sync/cloud/owner/sign-in', {
    data: { intent },
  })
  expect(started.status()).toBe(200)
  await followSignIn((await started.json()).data.authUrl)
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
        city: 'Oradea',
        country: 'RO',
        slug,
      }),
    },
  )
  expect(named.status).toBe(200)
}

test.describe
  .serial('Church profile and page address', () => {
    test.setTimeout(240_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await google.start()
      google.account = OWNER
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        SYNC_COMPACT_AFTER: '100000',
      })
      await signOutEverywhere(request)
    })

    test.afterAll(async ({ request }) => {
      await signOutEverywhere(request)
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a church connected without a name is asked for it on the cloud card', async ({
      page,
      request,
    }) => {
      await signInByRedirects(request, 'connect')
      await expect
        .poll(
          async () =>
            (await (await request.get('/api/sync/status')).json()).data.cloud
              ?.ownerEmail,
          SLOW,
        )
        .toBe(OWNER.email)

      await page.goto('/settings/cloud')
      const form = page.getByTestId('church-profile-form')
      await expect(form).toBeVisible(SLOW)
      // Cloud sync works meanwhile: the prompt blocks nothing.
      await expect(page.getByTestId('cloud-owner-email')).toBeVisible()
      await expect(form.getByTestId('church-profile-country')).toHaveAttribute(
        'data-value',
        'RO',
      )
      await expect(form.getByTestId('church-profile-save')).toBeDisabled()
      await form.getByTestId('church-profile-name').fill('Biserica Betel')
      await form.getByTestId('church-profile-city').fill('Oradea')
      await form.getByTestId('church-profile-save').click()

      const url = page.getByTestId('church-page-url')
      // The words every church's name has stay out of its address.
      await expect(url).toHaveText(/\/betel-oradea$/, SLOW)
      const status = (await (await request.get('/api/sync/status')).json()).data
      expect(status.cloud.profile).toMatchObject({
        name: 'Biserica Betel',
        city: 'Oradea',
        country: 'RO',
        slug: 'betel-oradea',
      })
      const page1 = await publicPage('betel-oradea')
      expect(page1.status).toBe(200)
      expect(page1.body).toMatchObject({
        name: 'Biserica Betel',
        city: 'Oradea',
      })
      expect(JSON.stringify(page1.body)).not.toContain(OWNER.email)
    })

    test('a taken address offers a free one; the old address leads to the new', async ({
      page,
    }) => {
      await otherChurchWithSlug('betel-din-oradea')
      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-profile')
      await card.getByTestId('church-profile-edit').click()

      const form = page.getByTestId('church-profile-form')
      await form.getByTestId('church-profile-slug').fill('betel-din-oradea')
      await form.getByTestId('church-profile-save').click()
      const taken = form.getByTestId('church-profile-taken')
      await expect(taken).toBeVisible()
      await taken.getByRole('button', { name: /betel-din-oradea-2/ }).click()
      await expect(form.getByTestId('church-profile-slug')).toHaveValue(
        'betel-din-oradea-2',
      )
      await form.getByTestId('church-profile-save').click()

      await expect(page.getByTestId('church-page-url')).toHaveText(
        /\/betel-din-oradea-2$/,
      )
      const viaOld = await publicPage('betel-oradea')
      expect(viaOld.body.slug).toBe('betel-din-oradea-2')
      // The other church keeps its address.
      expect((await publicPage('betel-din-oradea')).body.name).toBe('Betel')
    })

    test('a shared screen’s link lives under the church’s address', async ({
      request,
    }) => {
      const screens = (await (await request.get('/api/screens')).json())
        .data as { id: number }[]
      const shared = await request.post('/api/shared-screens', {
        data: {
          screenId: screens[0]?.id,
          expiresInHours: 1,
          followHidden: false,
        },
      })
      expect(shared.status()).toBe(201)
      const { id, url } = (await shared.json()).data as {
        id: string
        url: string
      }
      expect(url).toMatch(/\/betel-din-oradea-2\/watch#c=v1[\w-]{43}&r=/)
      await request.delete(`/api/shared-screens/${id}`)
    })
  })
