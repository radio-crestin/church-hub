import {
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Notes on a presentation's entries and blank screens between them (CH-488):
 * they are kept, a blank screen is a step like any other that shows nothing,
 * and what they say reaches only those who edit or run presentations: no
 * screen, and nobody who only watches. What "Edit as text" saves keeps the
 * entries it doesn't change as they are, or changes nothing at all.
 */

test.describe.configure({ mode: 'serial' })

const SECRET = 'secret-elder-prays'
const uniq = () => `${Date.now()} ${Math.random().toString(36).slice(2, 7)}`

interface Item {
  id: number
  itemType: string
  slideType: string | null
  slideContent: string | null
  note: string | null
  songId: number | null
  isSung: boolean
  advanceSeconds: number | null
  itemConfig: unknown
  sortOrder: number
  updatedAt: number
  childSchedule: { items: Item[] } | null
}

const programs: number[] = []
const songs: number[] = []
const users: number[] = []

async function send(
  request: APIRequestContext,
  method: 'post' | 'put',
  path: string,
  data: unknown = {},
) {
  const response = await request[method](path, { data })
  expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
  return (await response.json()).data
}

async function newProgram(request: APIRequestContext) {
  const { id } = await send(request, 'post', '/api/schedules', {
    title: `E2E notes ${uniq()}`,
  })
  programs.push(id)
  return id as number
}

async function newSong(request: APIRequestContext, name: string) {
  const song = await send(request, 'post', '/api/songs', {
    title: `E2E ${name} ${uniq()}`,
    slides: [{ content: `<p>${name} first verse</p>`, sortOrder: 0 }],
  })
  songs.push(song.id)
  return song as { id: number; title: string }
}

const add = (request: APIRequestContext, program: number, data: unknown) =>
  send(
    request,
    'post',
    `/api/schedules/${program}/items`,
    data,
  ) as Promise<Item>

async function itemsOf(request: APIRequestContext, program: number) {
  const response = await request.get(`/api/schedules/${program}`)
  return (await response.json()).data.items as Item[]
}

test.afterAll(async ({ request }) => {
  await request.post('/api/presentation/stop')
  for (const id of programs) await request.delete(`/api/schedules/${id}`)
  for (const id of songs) await request.delete(`/api/songs/${id}`)
  for (const id of users) await request.delete(`/api/users/${id}`)
})

test('a note and a blank screen are kept, changed and removed; one that can’t be kept changes nothing', async ({
  request,
}) => {
  const program = await newProgram(request)
  const song = await add(request, program, {
    songId: (await newSong(request, 'Noted')).id,
  })
  const note = (itemId: number, value: unknown) =>
    request.put(`/api/schedules/${program}/items/${itemId}/note`, {
      data: { note: value },
    })
  const notes = async () =>
    (await itemsOf(request, program)).map((item) => item.note)

  const blank = await add(request, program, {
    slideType: 'blank',
    note: '  Prayer\nThe elder prays  ',
  })
  expect(blank).toMatchObject({
    itemType: 'slide',
    slideType: 'blank',
    slideContent: null,
    note: 'Prayer\nThe elder prays',
  })
  await add(request, program, { slideType: 'blank' })
  expect(await notes()).toEqual([null, 'Prayer\nThe elder prays', null])

  expect((await note(song.id, 'Piano starts alone')).ok()).toBe(true)
  const kept = ['Piano starts alone', 'Prayer\nThe elder prays', null]
  expect(await notes()).toEqual(kept)

  for (const wrong of [undefined, 7, 'x'.repeat(5001)]) {
    expect((await note(song.id, wrong)).status()).toBe(400)
  }
  // Another presentation's entry isn't this one's to change.
  const other = await add(request, await newProgram(request), {
    slideType: 'blank',
  })
  expect((await note(other.id, 'Lost?')).status()).toBe(404)
  expect(await notes()).toEqual(kept)

  expect((await note(song.id, '  ')).ok()).toBe(true)
  expect(await notes()).toEqual([null, 'Prayer\nThe elder prays', null])
})

test('the presentation walks over a blank screen: nothing is shown, no note is sent, and what comes next is the entry after it', async ({
  request,
}) => {
  const program = await newProgram(request)
  const before = await newSong(request, 'Before')
  const after = await newSong(request, 'After')
  await add(request, program, { songId: before.id, note: SECRET })
  await add(request, program, { slideType: 'blank', note: SECRET })
  await add(request, program, { slideType: 'blank', note: SECRET })
  await add(request, program, { songId: after.id, note: SECRET })

  const shown: { type: string; index: number; next?: string }[] = []
  for (let step = 0; step < 4; step++) {
    const path = `/api/schedules/${program}/steps/${step}/present`
    const state = await send(request, 'post', path)
    expect(JSON.stringify(state)).not.toContain(SECRET)
    const { type, data } = state.temporaryContent
    shown.push({
      type,
      index: data.scheduleItemIndex,
      next: data.nextItemPreview?.title,
    })
    if (step === 1 || step === 2) expect(data.obsSceneName).toBe('')
  }
  expect(shown).toEqual([
    { type: 'song', index: 0, next: after.title },
    { type: 'scene', index: 1, next: after.title },
    { type: 'scene', index: 2, next: after.title },
    { type: 'song', index: 3, next: undefined },
  ])
  const pastTheEnd = await request.post(
    `/api/schedules/${program}/steps/4/present`,
  )
  expect(pastTheEnd.status()).toBe(404)
})

test('only who edits or runs presentations gets the notes, also of a presentation inside another', async ({
  playwright,
  request,
}) => {
  const inner = await newProgram(request)
  await add(request, inner, { slideType: 'blank', note: SECRET })
  const program = await newProgram(request)
  await add(request, program, { slideType: 'blank', note: SECRET })
  await add(request, program, { childScheduleId: inner })
  const queue = (await (await request.get('/api/schedules/queue')).json()).data
  const queued = await add(request, queue.id, {
    slideType: 'blank',
    note: SECRET,
  })

  /** What an account with these permissions gets of it all. */
  const readBy = async (permissions: readonly string[]) => {
    const created = await send(request, 'post', '/api/users', {
      name: `E2E notes ${uniq()}`,
      permissions: [...new Set(permissions)],
    })
    users.push(created.user.id)
    const person = await playwright.request.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    await send(person, 'post', '/api/auth/login', { userId: created.user.id })
    const answers: Record<string, string> = {}
    for (const path of [
      `/api/schedules/${program}`,
      '/api/schedules/queue',
      `/api/schedules/search?q=${SECRET}`,
      '/api/schedules',
      '/api/presentation/state',
    ]) {
      const response = await person.get(path)
      if (response.ok()) answers[path] = await response.text()
    }
    const written = await person.put(
      `/api/schedules/${queue.id}/items/${queued.id}/note`,
      { data: { note: SECRET } },
    )
    await person.dispose()
    return { answers, written: written.status() }
  }

  await send(request, 'post', `/api/schedules/${program}/steps/0/present`)
  for (const permissions of [
    ['programs.view', 'control_room.view'],
    [...WORSHIP_TEAM_ACCOUNT.permissions, 'control_room.view'],
  ]) {
    const { answers, written } = await readBy(permissions)
    expect(Object.keys(answers)).toContain(`/api/schedules/${program}`)
    expect(Object.keys(answers)).toContain('/api/schedules/queue')
    // They see that a blank screen is there, not what it says.
    expect(answers[`/api/schedules/${program}`]).toContain('"blank"')
    for (const [path, answer] of Object.entries(answers)) {
      expect(answer, path).not.toContain(SECRET)
    }
    expect(written).toBe(403)
  }
  for (const permissions of [
    ['programs.view', 'control_room.view', 'control_room.control'],
    [...WORSHIP_TEAM_LEAD_ACCOUNT.permissions, 'control_room.view'],
  ]) {
    const { answers } = await readBy(permissions)
    const { data } = JSON.parse(answers[`/api/schedules/${program}`])
    expect(data.items[0].note).toBe(SECRET)
    expect(data.items[1].childSchedule.items[0].note).toBe(SECRET)
    expect(answers['/api/schedules/queue']).toContain(SECRET)
  }
  await request.delete(`/api/schedules/${queue.id}/items/${queued.id}`)
})

test('what "Edit as text" saves keeps the entries it names as they are, in the new order', async ({
  request,
}) => {
  const program = await newProgram(request)
  const song = await newSong(request, 'Kept')
  const announcement = await add(request, program, {
    slideType: 'announcement',
    slideContent: '<p><b>Bold</b> words</p>',
    note: 'Read slowly',
  })
  const kept = await add(request, program, { songId: song.id })
  const music = await add(request, program, {
    media: { itemType: 'video', itemConfig: { source: 'random' } },
    note: 'Gone soon',
  })
  const removed = await add(request, program, { slideType: 'blank' })
  await send(
    request,
    'put',
    `/api/schedules/${program}/items/${kept.id}/sung`,
    {
      isSung: true,
    },
  )
  await send(
    request,
    'put',
    `/api/schedules/${program}/items/${kept.id}/advance`,
    { advanceSeconds: 42 },
  )
  const replace = (items: unknown[], more = {}) =>
    request.put(`/api/schedules/${program}/items/replace`, {
      data: {
        items,
        openedItemIds: [announcement, kept, music, removed].map((i) => i.id),
        ...more,
      },
    })
  const before = await itemsOf(request, program)

  // Entries that aren't there, or twice, and passages this Bible lacks:
  // refused, and nothing changes.
  const [translation] = (
    await (await request.get('/api/bible/translations')).json()
  ).data as { id: number }[]
  const noSuchVerse = {
    type: 'slide',
    slideType: 'versete_tineri',
    verseteTineriEntries: [
      {
        translationId: translation.id,
        bookCode: 'JHN',
        bookName: 'Ioan',
        startChapter: 3,
        startVerse: 99,
        endChapter: 3,
        endVerse: 99,
      },
    ],
  }
  const other = await add(request, await newProgram(request), {
    slideType: 'blank',
  })
  for (const items of [
    [{ keepItemId: other.id }],
    [{ keepItemId: kept.id }, { keepItemId: kept.id }],
  ]) {
    expect((await replace(items)).status()).toBe(400)
    expect(await itemsOf(request, program)).toEqual(before)
  }
  const refused = await (
    await replace([{ keepItemId: kept.id }, noSuchVerse], {
      allOrNothing: true,
    })
  ).json()
  expect(refused.data).toMatchObject({
    success: false,
    skippedItems: [{ index: 1, reference: 'Ioan 3:99' }],
  })
  expect(await itemsOf(request, program)).toEqual(before)

  const saved = await replace([
    { keepItemId: music.id, note: null },
    { type: 'slide', slideType: 'blank', note: 'Prayer' },
    { keepItemId: kept.id, note: 'Slower' },
    { keepItemId: announcement.id },
  ])
  expect(saved.ok(), await saved.text()).toBe(true)
  const now = await itemsOf(request, program)
  const { updatedAt: _u, sortOrder: _s, ...sameSong } = before[1]
  expect(now).toMatchObject([
    { id: music.id, itemType: 'video', itemConfig: { source: 'random' } },
    { slideType: 'blank', note: 'Prayer' },
    {
      ...sameSong,
      note: 'Slower',
      isSung: true,
      advanceSeconds: 42,
    },
    {
      id: announcement.id,
      slideContent: '<p><b>Bold</b> words</p>',
      note: 'Read slowly',
    },
  ])
  expect(now[0].note).toBeNull()
  expect(now.map(({ id }) => id)).not.toContain(removed.id)
})

test('what others did to the presentation while its text was open stays: what they added in its place, their notes, what they removed', async ({
  request,
}) => {
  const program = await newProgram(request)
  const say = (note: string, afterItemId?: number) =>
    add(request, program, { slideType: 'blank', note, afterItemId })
  const [first, second, third, fourth] = [
    await say('first'),
    await say('second'),
    await say('third'),
    await say('fourth'),
  ]
  const openedItemIds = [first.id, second.id, third.id, fourth.id]

  // Meanwhile, somebody else:
  await say('added after the first', first.id)
  await say('added after the third', third.id)
  await say('added at the end')
  await request.delete(`/api/schedules/${program}/items/${fourth.id}`)
  await send(
    request,
    'put',
    `/api/schedules/${program}/items/${second.id}/note`,
    { note: 'second, their words' },
  )

  // The text moves the second to the front, drops the third and adds one.
  await send(request, 'put', `/api/schedules/${program}/items/replace`, {
    openedItemIds,
    items: [
      { keepItemId: second.id },
      { keepItemId: first.id, note: 'first, my words' },
      { type: 'slide', slideType: 'blank', note: 'mine' },
      { keepItemId: fourth.id },
    ],
  })
  expect((await itemsOf(request, program)).map(({ note }) => note)).toEqual([
    'second, their words',
    // Both followed what is gone: they stay with what is before it.
    'added after the third',
    'added at the end',
    'first, my words',
    'added after the first',
    'mine',
  ])
})

test('a phone on an older version, whose text shows neither notes nor blank screens nor videos, loses none of them', async ({
  request,
}) => {
  const program = await newProgram(request)
  const song = await newSong(request, 'Older')
  const other = await newSong(request, 'Other')
  const [translation] = (
    await (await request.get('/api/bible/translations')).json()
  ).data as { id: number }[]
  const reading = (personName: string) => ({
    personName,
    translationId: translation.id,
    bookCode: 'JHN',
    bookName: 'Ioan',
    startChapter: 3,
    startVerse: 16,
    endChapter: 3,
    endVerse: 16,
  })
  for (const data of [
    { songId: song.id, note: 'Slowly' },
    { slideType: 'blank', note: 'Prayer' },
    { verseteTineriEntries: [reading('Ana')], note: 'Microphone 2' },
    {
      slideType: 'announcement',
      slideContent: '<p>Bread &amp; <b>wine</b>!</p>',
      note: 'Wait',
    },
    { media: { itemType: 'video', itemConfig: { source: 'random' } } },
    { songId: other.id },
  ]) {
    await add(request, program, data)
  }
  const before = await itemsOf(request, program)

  // As v0.1.130 sends it: no ids of entries, the other song's line deleted,
  // the reader changed.
  const items = (readerName: string) => [
    { type: 'song', songId: song.id },
    {
      type: 'slide',
      slideType: 'versete_tineri',
      verseteTineriEntries: [reading(readerName)],
    },
    {
      type: 'slide',
      slideType: 'announcement',
      // It writes a space for every tag.
      slideContent: '<p>Bread &amp; wine !</p>',
    },
  ]
  const save = (readerName: string) =>
    send(request, 'put', `/api/schedules/${program}/items/replace`, {
      items: items(readerName),
    })
  const saved = async () =>
    (await itemsOf(request, program)).map(({ id, note }) => [id, note])
  await save('Ana')
  expect(await saved()).toEqual(
    before.slice(0, 5).map(({ id, note }) => [id, note]),
  )

  await save('Maria')
  const now = await itemsOf(request, program)
  expect(now.map(({ note }) => note)).toEqual([
    'Slowly',
    'Prayer',
    null,
    'Wait',
    null,
  ])
  expect(now[2]).toMatchObject({
    verseteTineriEntries: [{ personName: 'Maria' }],
  })

  // Emptied on purpose, as the queue is: nothing stays.
  await send(request, 'put', `/api/schedules/${program}/items/replace`, {
    items: [],
  })
  expect(await saved()).toEqual([])
})
