import {
  type APIRequestContext,
  expect,
  type PlaywrightWorkerArgs,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { withDatabase } from './helpers/plain-secrets'
import { WORSHIP_TEAM_ACCOUNT } from '../../server/src/service/users/defaultAccounts'

/**
 * Proposals to the control room, through the API: who may propose
 * (`control_room.propose`, the Worship team) sends a song slide or a Bible
 * passage and sees only their own; who may present answers them (presented,
 * added, dismissed), once; a waiting one can be withdrawn by its proposer;
 * at most 10 a person in 10 minutes; nobody else gets in. Each test makes
 * its own accounts, so the suite's other users and the rate limit's memory
 * stay apart.
 */

test.describe.configure({ mode: 'serial' })

type Playwright = PlaywrightWorkerArgs['playwright']

interface Proposal {
  id: string
  title: string
  detail: string | null
  note: string | null
  state: string
  proposedBy: { userId: number; name: string }
  decidedBy: string | null
  target: Record<string, unknown>
  verses: { verse: number; text: string }[]
}

const PROPOSER = ['songs.view', 'bible.view', 'control_room.propose']
const OPERATOR = [
  'control_room.view',
  'control_room.control',
  'songs.view',
  'bible.view',
]

const madeUsers: number[] = []
const madeSongs: number[] = []

/** A new account with `permissions`, signed in in its own request context. */
async function signedInUser(
  playwright: Playwright,
  admin: APIRequestContext,
  permissions: string[],
) {
  const name = `E2E proposals ${permissions.length} ${Date.now()} ${Math.random()}`
  const created = await admin.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const id = (await created.json()).data.user.id as number
  madeUsers.push(id)
  const context = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
  })
  const login = await context.post('/api/auth/login', { data: { userId: id } })
  expect(login.ok()).toBe(true)
  return { id, name, context }
}

async function newSong(admin: APIRequestContext) {
  const response = await admin.post('/api/songs', {
    data: {
      title: `E2E Proposed song ${Date.now()}`,
      slides: [
        { content: '<p>First verse line</p>', sortOrder: 0 },
        { content: '<p>Second verse line</p>', sortOrder: 1 },
      ],
    },
  })
  expect(response.ok()).toBe(true)
  const song = (await response.json()).data as { id: number; title: string }
  madeSongs.push(song.id)
  return song
}

async function translationId(admin: APIRequestContext): Promise<number> {
  const translations = (
    await (await admin.get('/api/bible/translations')).json()
  ).data as { id: number }[]
  expect(translations.length).toBeGreaterThan(0)
  return translations[0].id
}

const propose = (context: APIRequestContext, data: unknown) =>
  context.post('/api/proposals', { data })

async function proposalsOf(context: APIRequestContext): Promise<Proposal[]> {
  const response = await context.get('/api/proposals')
  expect(response.status()).toBe(200)
  return (await response.json()).data
}

/** Answers every proposal still waiting, so the counts start from none. */
async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

test.afterAll(async ({ request }) => {
  await dismissWaiting(request)
  for (const id of madeUsers) await request.delete(`/api/users/${id}`)
  for (const id of madeSongs) await request.delete(`/api/songs/${id}`)
})

test('proposals: the Worship team proposes and withdraws, the operator answers once; every check and limit holds', async ({
  playwright,
  request: admin,
  request,
}) => {
  await test.step('the Worship team proposes, withdraws its own, the operator answers once; every route documented', async () => {
    await test.step('the Worship team proposes a slide and a passage; the operator answers each once', async () => {
      const worship = await signedInUser(playwright, admin, PROPOSER)
      const operator = await signedInUser(playwright, admin, OPERATOR)
      const song = await newSong(admin)
      const bible = await translationId(admin)

      const slide = await propose(worship.context, {
        target: { kind: 'song', songId: song.id, slideIndex: 1 },
        note: '  For after the sermon  ',
      })
      expect(slide.status()).toBe(201)
      const sent = (await slide.json()).data as Proposal
      expect(sent).toMatchObject({
        title: song.title,
        detail: 'Second verse line',
        note: 'For after the sermon',
        state: 'waiting',
        proposedBy: { userId: worship.id, name: worship.name },
      })

      const passage = await propose(worship.context, {
        target: {
          kind: 'bible',
          translationId: bible,
          bookCode: 'gen',
          startChapter: 1,
          startVerse: 1,
          endVerse: 3,
        },
      })
      expect(passage.status()).toBe(201)
      const verses = (await passage.json()).data as Proposal
      expect(verses.title).toMatch(/ 1:1-3$/)
      expect(verses.target).toMatchObject({ bookCode: 'GEN', endChapter: 1 })
      expect(verses.verses.map((v) => v.verse)).toEqual([1, 2, 3])

      // The operator sees both, newest first; the proposer only their own.
      const seen = await proposalsOf(operator.context)
      expect(seen.map((p) => p.id).slice(0, 2)).toEqual([verses.id, sent.id])
      const mine = await proposalsOf(worship.context)
      expect(mine.every((p) => p.proposedBy.userId === worship.id)).toBe(true)

      // The proposer can't answer; the operator presents one and dismisses the other.
      const selfAccept = await worship.context.post(
        `/api/proposals/${sent.id}/accept`,
        { data: { outcome: 'presented' } },
      )
      expect(selfAccept.status()).toBe(403)
      const accepted = await operator.context.post(
        `/api/proposals/${sent.id}/accept`,
        { data: { outcome: 'presented' } },
      )
      expect(accepted.status()).toBe(200)
      expect((await accepted.json()).data).toMatchObject({
        state: 'presented',
        decidedBy: operator.name,
      })
      const dismissed = await operator.context.post(
        `/api/proposals/${verses.id}/dismiss`,
      )
      expect(dismissed.status()).toBe(200)

      // Answered once: a second answer, or withdrawing it now, is refused.
      const again = await operator.context.post(
        `/api/proposals/${verses.id}/accept`,
        { data: { outcome: 'queued' } },
      )
      expect(again.status()).toBe(409)
      expect(
        (await worship.context.delete(`/api/proposals/${verses.id}`)).status(),
      ).toBe(409)

      const outcomes = await proposalsOf(worship.context)
      expect(outcomes.find((p) => p.id === sent.id)?.state).toBe('presented')
      expect(outcomes.find((p) => p.id === verses.id)?.state).toBe('dismissed')

      await worship.context.dispose()
      await operator.context.dispose()
    })
    await test.step('a proposer withdraws their own waiting proposal, never someone else’s', async () => {
      const worship = await signedInUser(playwright, admin, PROPOSER)
      const other = await signedInUser(playwright, admin, PROPOSER)
      const song = await newSong(admin)

      const sent = (
        await (
          await propose(worship.context, {
            target: { kind: 'song', songId: song.id },
          })
        ).json()
      ).data as Proposal
      expect(sent.detail).toBeNull()

      expect(
        (await other.context.delete(`/api/proposals/${sent.id}`)).status(),
      ).toBe(404)
      expect(
        (await worship.context.delete(`/api/proposals/${sent.id}`)).status(),
      ).toBe(200)
      expect(
        (await proposalsOf(worship.context)).map((p) => p.id),
      ).not.toContain(sent.id)

      await worship.context.dispose()
      await other.context.dispose()
    })
    await test.step('every proposals route is in the API docs', async () => {
      const { paths } = await (await request.get('/api/openapi.json')).json()
      expect(paths['/api/proposals'].get).toBeTruthy()
      expect(paths['/api/proposals'].post.requestBody).toBeTruthy()
      expect(paths['/api/proposals/{id}'].delete).toBeTruthy()
      expect(paths['/api/proposals/{id}/accept'].post.requestBody).toBeTruthy()
      expect(paths['/api/proposals/{id}/dismiss'].post).toBeTruthy()
    })
  })
  await test.step('proposals are checked: bible.view, the target, the permission and a rate limit', async () => {
    await test.step('proposing a verse needs bible.view, and its text never reaches who lacks it', async () => {
      const songsOnly = await signedInUser(playwright, admin, [
        'songs.view',
        'control_room.propose',
      ])
      const worship = await signedInUser(playwright, admin, PROPOSER)
      const bible = await translationId(admin)
      const verse = {
        kind: 'bible',
        translationId: bible,
        bookCode: 'GEN',
        startChapter: 1,
        startVerse: 1,
      }

      const refused = await propose(songsOnly.context, { target: verse })
      expect(refused.status()).toBe(403)
      expect(await refused.text()).not.toContain('"verses"')

      // A passage proposed by someone who may read it stays out of their list.
      expect((await propose(worship.context, { target: verse })).status()).toBe(
        201,
      )
      const seen = await proposalsOf(songsOnly.context)
      expect(seen.some((p) => p.target.kind === 'bible')).toBe(false)
      expect(seen.flatMap((p) => p.verses)).toEqual([])

      // An operator without bible.view can't answer it either.
      const operator = await signedInUser(playwright, admin, [
        'control_room.view',
        'control_room.control',
        'songs.view',
      ])
      const passage = (await proposalsOf(worship.context)).find(
        (p) => p.target.kind === 'bible',
      ) as Proposal
      expect(
        (await proposalsOf(operator.context)).map((p) => p.id),
      ).not.toContain(passage.id)
      expect(
        (
          await operator.context.post(`/api/proposals/${passage.id}/dismiss`)
        ).status(),
      ).toBe(403)

      await songsOnly.context.dispose()
      await worship.context.dispose()
      await operator.context.dispose()
    })
    await test.step('a malformed or missing target is refused, and so is anyone without the permission', async () => {
      const worship = await signedInUser(playwright, admin, PROPOSER)
      const viewer = await signedInUser(playwright, admin, ['songs.view'])
      const song = await newSong(admin)

      expect(
        (await propose(worship.context, { target: { kind: 'x' } })).status(),
      ).toBe(400)
      expect(
        (
          await propose(worship.context, {
            target: { kind: 'song', songId: 999_999_999 },
          })
        ).status(),
      ).toBe(404)
      expect(
        (
          await propose(worship.context, {
            target: { kind: 'song', songId: song.id, slideIndex: 9 },
          })
        ).status(),
      ).toBe(404)
      expect(
        (
          await propose(worship.context, {
            target: { kind: 'song', songId: song.id },
            note: 'x'.repeat(141),
          })
        ).status(),
      ).toBe(400)

      expect((await viewer.context.get('/api/proposals')).status()).toBe(403)
      expect(
        (
          await propose(viewer.context, {
            target: { kind: 'song', songId: song.id },
          })
        ).status(),
      ).toBe(403)
      const someone = (await proposalsOf(admin))[0]
      if (someone) {
        expect(
          (
            await viewer.context.post(`/api/proposals/${someone.id}/dismiss`)
          ).status(),
        ).toBe(403)
      }

      await worship.context.dispose()
      await viewer.context.dispose()
    })
    await test.step('at most 10 proposals a person in 10 minutes', async () => {
      const worship = await signedInUser(playwright, admin, PROPOSER)
      const song = await newSong(admin)
      const target = { kind: 'song', songId: song.id }

      for (let i = 0; i < 10; i++) {
        expect((await propose(worship.context, { target })).status()).toBe(201)
      }
      const refused = await propose(worship.context, { target })
      expect(refused.status()).toBe(429)
      expect(Number(refused.headers()['retry-after'])).toBeGreaterThan(0)

      // Someone else still may.
      const other = await signedInUser(playwright, admin, PROPOSER)
      expect((await propose(other.context, { target })).status()).toBe(201)

      await worship.context.dispose()
      await other.context.dispose()
    })
  })
})

test.describe('an install that had the Worship team before', () => {
  test.describe.configure({ timeout: 300_000 })

  const pc = new ExtraServer()
  const PERMISSION = 'control_room.propose'
  const SEED = `user_permission:${WORSHIP_TEAM_ACCOUNT.key}:${PERMISSION}`

  const worshipPermissions = () =>
    withDatabase(pc.databasePath, (db) =>
      (
        db
          .prepare(
            `SELECT p.permission FROM user_permissions p
             JOIN users u ON u.id = p.user_id WHERE u.uuid = ?`,
          )
          .all(WORSHIP_TEAM_ACCOUNT.uuid) as { permission: string }[]
      ).map((row) => row.permission),
    )

  async function restart(edit: Parameters<typeof withDatabase>[1]) {
    await pc.stop()
    withDatabase(pc.databasePath, edit)
    await pc.start()
  }

  test.afterAll(async () => {
    await pc.dispose()
  })

  test('gets the new permission once; taken away, it stays away', async () => {
    await pc.start()
    expect(worshipPermissions()).toContain(PERMISSION)

    // As a version before proposals left it.
    const removePermission = (
      db: Parameters<Parameters<typeof withDatabase>[1]>[0],
    ) =>
      db
        .prepare(
          `DELETE FROM user_permissions WHERE permission = ? AND user_id =
             (SELECT id FROM users WHERE uuid = ?)`,
        )
        .run(PERMISSION, WORSHIP_TEAM_ACCOUNT.uuid)
    await restart((db) => {
      removePermission(db)
      db.prepare('DELETE FROM seeded_defaults WHERE item = ?').run(SEED)
    })
    expect(worshipPermissions()).toContain(PERMISSION)

    // The church took it away: the next start leaves it so.
    await restart(removePermission)
    expect(worshipPermissions()).not.toContain(PERMISSION)
  })
})
