import { afterEach, beforeEach, expect, test } from 'bun:test'
import { runBackupMaintenance } from '../src/backup/runBackupMaintenance'
import { FEEDBACK_KEPT_DAYS, PICTURE_MAX_BYTES } from '../src/feedback/constants'
import { FEEDBACK_PREFIX } from '../src/feedback/feedbackKeys'
import type { StoredFeedback } from '../src/feedback/types'
import app from '../src/index'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { BackupHarness, backupEnv } from './support/backupHarness'

/**
 * Feedback sent from the app: anyone may send it, within limits; it stays
 * in the private bucket and only a signed-in admin of the panel can list
 * it, open its picture or delete it. Run with `bun test` from
 * churchhub-backend/.
 */
const ADMIN = { sub: 'google-sub-admin', email: 'admin@example.com' }
const PICTURE = `data:image/jpeg;base64,${btoa('a marked-up picture')}`
const DAY_MS = 24 * 60 * 60 * 1000

let harness: BackupHarness
beforeEach(() => {
  harness = new BackupHarness(
    backupEnv({
      ADMIN_EMAILS: ADMIN.email,
      FEEDBACK_RATE_LIMITER: createMemoryRateLimiter({ limit: 60, periodSeconds: 60 }),
      FEEDBACK_DAILY_RATE_LIMITER: createMemoryRateLimiter({ limit: 60, periodSeconds: 86_400 }),
    })
  )
  harness.install()
})
afterEach(() => harness.restore())

const request = (path: string, init: RequestInit = {}) =>
  app.request(`https://backend.test${path}`, init, harness.env)
const send = (body: unknown) =>
  request('/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const storedKeys = () => harness.s3.keys().filter((key) => key.startsWith(FEEDBACK_PREFIX))

async function signedInAdmin() {
  const { cookie } = await harness.adminSignIn(ADMIN)
  const session = (await (await harness.adminApi('/session', { cookie })).json()) as { csrfToken: string }
  return { cookie, csrf: session.csrfToken }
}

async function listed(admin: { cookie: string | null }, page = 1) {
  const response = await harness.adminApi(`/feedback?page=${page}`, admin)
  return (await response.json()) as { feedback: StoredFeedback[]; total: number; hasMore: boolean }
}

test('an admin reads what was sent, with its picture, newest first', async () => {
  const first = await send({
    message: '  The clock is wrong ',
    pictureNotes: ['Here\nit shows 12:00', ' '],
    picture: PICTURE,
    email: 'ana@example.com',
    route: '/songs/12',
    appVersion: '0.1.119',
  })
  expect(first.status).toBe(201)
  expect(await first.json()).toEqual({ received: true })
  await Bun.sleep(2)
  await send({ message: 'Thank you' })

  const admin = await signedInAdmin()
  const { feedback, total, hasMore } = await listed(admin)
  expect({ total, hasMore }).toEqual({ total: 2, hasMore: false })
  expect(feedback.map((entry) => entry.message)).toEqual(['Thank you', 'The clock is wrong'])
  expect(feedback[1]).toMatchObject({
    pictureNotes: ['Here it shows 12:00'],
    email: 'ana@example.com',
    route: '/songs/12',
    appVersion: '0.1.119',
    hasPicture: true,
  })
  const picture = await harness.adminApi(`/feedback/${feedback[1].id}/picture`, admin)
  expect(await picture.json()).toEqual({ picture: PICTURE })
  expect((await harness.adminApi(`/feedback/${feedback[0].id}/picture`, admin)).status).toBe(404)
})

test('nobody but a signed-in admin can list, open or delete feedback', async () => {
  await send({ message: 'Private', picture: PICTURE })
  const admin = await signedInAdmin()
  const [{ id }] = (await listed(admin)).feedback
  const kept = storedKeys()

  for (const [method, path] of [
    ['GET', '/feedback'],
    ['GET', `/feedback/${id}/picture`],
    ['DELETE', `/feedback/${id}`],
  ]) {
    expect((await harness.adminApi(path, { method })).status).toBe(403)
  }
  // Nor at the public address it was sent to.
  for (const path of ['/feedback', `/feedback/${id}`, `/feedback/${id}/picture`]) {
    expect((await request(path)).status).toBe(404)
  }
  // An admin's deletion needs the CSRF token.
  expect((await harness.adminApi(`/feedback/${id}`, { method: 'DELETE', cookie: admin.cookie })).status).toBe(403)
  expect(storedKeys()).toEqual(kept)
})

test('an admin deletes a message with its picture; no other object can be named', async () => {
  await send({ message: 'Delete me', picture: PICTURE })
  const admin = await signedInAdmin()
  const [{ id }] = (await listed(admin)).feedback
  const others = harness.s3.keys().filter((key) => !key.startsWith(FEEDBACK_PREFIX))

  for (const other of ['..%2F..%2Faccounts%2Findex', 'x', `${id}x`]) {
    expect((await harness.adminApi(`/feedback/${other}`, { ...admin, method: 'DELETE' })).status).toBe(400)
  }
  expect((await harness.adminApi(`/feedback/${id}`, { ...admin, method: 'DELETE' })).status).toBe(200)
  expect(storedKeys()).toEqual([])
  expect(harness.s3.keys()).toEqual(expect.arrayContaining(others))
  expect((await harness.adminApi(`/feedback/${id}`, { ...admin, method: 'DELETE' })).status).toBe(404)
})

test('refuses what is empty, too large or not a picture, and stores nothing', async () => {
  const refused: [unknown, number][] = [
    [{}, 400],
    [{ message: '  ', pictureNotes: ['a note alone'] }, 400],
    [{ message: 'x'.repeat(5001) }, 400],
    [{ message: 'Hello', email: 'not an email' }, 400],
    [{ message: 'Hello', pictureNotes: Array(31).fill('note') }, 400],
    [{ picture: `data:image/svg+xml;base64,${btoa('<svg/>')}` }, 400],
    [{ picture: 'https://example.com/picture.jpg' }, 400],
    [{ picture: `data:image/png;base64,${'A'.repeat(Math.ceil(PICTURE_MAX_BYTES / 3) * 4 + 4)}` }, 413],
    [{ message: 'x'.repeat(9 * 1024 * 1024) }, 413],
  ]
  for (const [body, status] of refused) expect((await send(body)).status).toBe(status)
  expect(storedKeys()).toEqual([])
})

test('each address is limited, a minute and a day; without limiters it is off', async () => {
  for (const name of ['FEEDBACK_RATE_LIMITER', 'FEEDBACK_DAILY_RATE_LIMITER'] as const) {
    const before = harness.env[name]
    harness.env[name] = createMemoryRateLimiter({ limit: 1, periodSeconds: 60 })
    expect((await send({ message: 'One' })).status).toBe(201)
    const limited = await send({ message: 'Two' })
    expect(limited.status).toBe(429)
    expect(await limited.json()).toMatchObject({ code: 'rate_limited' })
    delete harness.env[name]
    expect((await send({ message: 'Three' })).status).toBe(503)
    harness.env[name] = before
  }
})

test('maintenance deletes feedback past its year, and only that', async () => {
  await send({ message: 'Old', picture: PICTURE })
  const old = storedKeys()
  for (const key of old) {
    harness.s3.modified.set(`backups/${key}`, Date.now() - (FEEDBACK_KEPT_DAYS + 1) * DAY_MS)
  }
  await send({ message: 'New', picture: PICTURE })
  await runBackupMaintenance(harness.env, { reconcile: true })
  expect(storedKeys()).toHaveLength(2)
  for (const key of old) expect(storedKeys()).not.toContain(key)
})
