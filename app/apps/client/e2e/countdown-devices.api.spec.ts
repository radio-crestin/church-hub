import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  countdownConfig,
  shownContent,
  turnCountdown,
} from './helpers/countdown'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinTarget } from './helpers/join-target'
import { mintDevice } from './helpers/mint-device'
import { SyncService } from './helpers/sync-service'
import {
  type LiveTarget,
  liveUrl,
} from '../../server/src/service/live-sync/liveUrl'
import type { LiveState } from '../../server/src/service/live-sync/types'

/**
 * A countdown between the church's devices (T-407): what a phone presented
 * while the PC was off goes on on the PC, by the PC's own clock whatever the
 * phone's says, and has its zero there when the phone is gone.
 */

const MINUTE = 60_000
/** The phone's clock is this far behind. */
const PHONE_BEHIND = 4 * MINUTE

const s3 = new FakeS3()
const service = new SyncService()
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_BACKEND_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
})

test.afterAll(async () => {
  try {
    await pc.dispose()
  } finally {
    await service.dispose()
    await s3.stop()
  }
})

/** "HH:MM" on this computer, some minutes from now. */
const clock = (minutes: number) =>
  new Date(Date.now() + minutes * MINUTE).toTimeString().slice(0, 5)

/** The phone presents, as its own server would send it. */
async function phoneShows(
  request: APIRequestContext,
  phone: LiveTarget,
  temporaryContent: object | null,
) {
  const state = {
    v: 1,
    isPresenting: temporaryContent !== null,
    isHidden: false,
    temporaryContent,
    slideHighlights: [],
    currentSongSlide: null,
    lastSongSlide: null,
    refs: {},
    sentAt: Date.now() - PHONE_BEHIND,
  } as unknown as LiveState
  const res = await request.put(liveUrl(phone), {
    headers: { Authorization: `Bearer ${phone.token}` },
    data: { id: crypto.randomUUID().replaceAll('-', ''), state },
  })
  expect(res.status(), await res.text()).toBe(200)
}

const words = (content: string) => ({ type: 'announcement', data: { content } })

test('the PC goes on with a phone’s countdown, right by its own clock, and is the PC’s own again after', async ({
  request,
}) => {
  test.setTimeout(240_000)
  await s3.start()
  await service.start(s3.endpoint)
  await pc.start(pcEnv())
  let api = await pc.adminRequest()
  const joined = await api.post('/api/sync/cloud', {
    data: { serviceUrl: service.url },
  })
  expect(joined.status()).toBe(200)
  const users = (await (await api.get('/api/auth/local-users')).json())
    .data as { id: number; isSuperAdmin: boolean }[]
  const admin = users.find((user) => user.isSuperAdmin)!.id
  const phone = await joinTarget(
    service.url,
    await mintDevice(api, admin, 'E2E phone'),
  )
  await turnCountdown(api, true)
  const restart = async (meanwhile: () => Promise<void>) => {
    await api.dispose()
    await pc.stop()
    await meanwhile()
    await pc.start(pcEnv())
    api = await pc.adminRequest()
  }
  const text = async () => (await shownContent(api)).content?.data.content

  await test.step('its time left is right on the PC, whose clock is minutes ahead', async () => {
    let endsAt = 0
    await restart(async () => {
      endsAt = Date.now() + 25_000
      await phoneShows(request, phone, {
        ...words(''),
        countdown: {
          itemId: null,
          config: countdownConfig(),
          endsAt: endsAt - PHONE_BEHIND,
          pausedMs: null,
          ended: null,
        },
      })
    })
    const shown = async () => (await shownContent(api)).content?.countdown
    await expect.poll(async () => !!(await shown())).toBe(true)
    expect(Math.abs((await shown())!.endsAt - endsAt)).toBeLessThan(1500)
  })

  await test.step('the phone is gone at zero: the PC shows its message', async () => {
    await expect.poll(text, { timeout: 45_000 }).toBe('<p>Welcome!</p>')
  })

  await test.step('one started on the PC right after the phone’s slide has its zero at once', async () => {
    await restart(() => phoneShows(request, phone, words('<p>Hello</p>')))
    await expect.poll(text).toBe('<p>Hello</p>')
    await api.post('/api/countdown', {
      data: { config: countdownConfig({ until: 'time', time: clock(-10) }) },
    })
    // Sooner than the wait for a presenter that is gone.
    await expect.poll(text, { timeout: 3000 }).toBe('<p>Welcome!</p>')
  })

  await test.step('screens the phone emptied hold no presentation back', async () => {
    const made = await api.post('/api/schedules', { data: { title: 'Doors' } })
    const { id } = (await made.json()).data
    await api.post(`/api/schedules/${id}/items`, {
      data: { slideType: 'announcement', slideContent: '<p>Doors</p>' },
    })
    await api.post('/api/schedules', {
      data: {
        id,
        title: 'Doors',
        automation: {
          startOnDays: { days: [0, 1, 2, 3, 4, 5, 6], from: clock(1) },
        },
      },
    })
    // Emptied before the PC is turned off: with a slide still up, it would
    // hold back what starts by itself.
    await api.post('/api/presentation/clear-temporary')
    await restart(() => phoneShows(request, phone, null))
    await expect.poll(text, { timeout: 75_000 }).toBe('<p>Doors</p>')
  })
  await api.dispose()
})
