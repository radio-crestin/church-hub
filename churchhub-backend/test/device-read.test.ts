import { beforeEach, expect, test } from 'bun:test'
import app from '../src/index'
import { sha256Hex } from '../src/library/sha256Hex'
import { gunzipJson, gzipJson } from '../src/sync/gzipJson'
import { churchPrefix } from '../src/sync/churchPrefix'
import { compact } from '../src/sync/compact'
import { mayRead } from '../src/sync/read/readableRow'
import { readView } from '../src/sync/read/readView'
import { registerChurch } from '../src/sync/registerChurch'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { readChurch } from '../src/sync/state/readChurch'
import { updateChurch } from '../src/sync/state/updateChurch'
import {
  COLLECTION_BY_TYPE,
  type EntityType,
  type Head,
  type Segment,
  type Snapshot,
} from '../src/sync/types'
import { live, send, useLiveHarness } from './support/liveHarness'

/**
 * What a joined device reads from the cloud (routes/deviceRead.ts): the
 * church's library cut to its user's rights of this moment, at an address
 * that stops with the device. The church PC keeps reading the bucket.
 */
useLiveHarness()

let churchId = ''
let pc = ''

const row = (type: EntityType, uuid: string, data: Record<string, unknown> = {}) => ({
  type,
  uuid,
  op: 'upsert' as const,
  author: null,
  data: { uuid, createdAt: 1, updatedAt: 1, ...data },
})
const person = (uuid: string, permissions: string[], more: Record<string, unknown> = {}) =>
  row('user', uuid, {
    name: `Name of ${uuid}`,
    email: `${uuid}@church.test`,
    roleUuid: null,
    isSuperAdmin: 0,
    isActive: 1,
    permissions,
    ...more,
  })
const gone = (type: EntityType, uuid: string) => ({
  type,
  uuid,
  op: 'delete' as const,
  author: null,
  deletedAt: Math.floor(Date.now() / 1000),
})

/** The PC's write, each change on the version the church holds. */
async function write(...changes: Array<ReturnType<typeof row> | ReturnType<typeof gone>>) {
  const versions = (await stateNow()).versions
  const response = await send(`/sync/churches/${churchId}/changes`, 'POST', pc, {
    changes: changes.map((change) => ({
      ...change,
      baseVersion: Math.abs(versions[`${change.type}:${change.uuid}`] ?? 0),
    })),
  })
  expect(response.status).toBe(200)
}

async function stateNow() {
  const church = await readChurch(createSyncStore(live.env), churchId)
  if (!church) throw new Error('no church')
  return church.state
}

async function join(userId: string, by = pc) {
  const response = await send(`/sync/churches/${churchId}/devices`, 'POST', by, {
    userId,
    name: `${userId}'s phone`,
  })
  return { status: response.status, ...((await response.json()) as { token: string; deviceId: string }) }
}

async function addressOf(token: string) {
  const answer = await (await send(`/sync/churches/${churchId}/path`, 'GET', token)).json()
  return answer as { readUrl: string; pathSecret?: string }
}

const get = async (url: string, headers: Record<string, string> = {}) =>
  app.request(url, { headers }, live.env)

/** Everything a device reads from nothing: its head, snapshot and segments, as its server applies them. */
async function readAll(readUrl: string) {
  const head = (await (await get(`${readUrl}/head.json`)).json()) as Head
  const file = async <T>(key: string) => {
    const response = await get(`${readUrl}/${key}`)
    expect(response.status).toBe(200)
    return gunzipJson<T>(await response.arrayBuffer())
  }
  const snapshot = head.snapshot && (await file<Snapshot>(head.snapshot.key))
  const segments = await Promise.all(head.segments.map((ref) => file<Segment>(ref.key)))
  const rows = new Map<string, Record<string, unknown>>()
  const named = new Set<string>(Object.keys(snapshot?.versions ?? {}))
  for (const [type, name] of Object.entries(COLLECTION_BY_TYPE)) {
    for (const item of snapshot?.[name] ?? []) rows.set(`${type}:${item.uuid}`, item)
  }
  for (const tomb of snapshot?.tombstones ?? []) named.add(`${tomb.entityType}:${tomb.uuid}`)
  for (const change of segments.flatMap((segment) => segment.changes)) {
    const key = `${change.type}:${change.uuid}`
    named.add(key)
    if (change.data) rows.set(key, change.data)
    else rows.delete(key)
  }
  return { head, rows, named: new Set([...named, ...rows.keys()]) }
}

/** One row of every kind the church syncs. */
const LIBRARY = [
  row('song', 'song1', { title: 'Mare ești Tu' }),
  row('song_category', 'category1'),
  row('song_group', 'group1'),
  row('song_tag', 'tag1'),
  row('song_bookmark', 'songmark1'),
  row('song_bookmark_note', 'songnote1'),
  row('chord_version', 'chords1'),
  row('user_chord_choice', 'choice1'),
  row('bible_bookmark', 'biblemark1'),
  row('bible_bookmark_note', 'biblenote1'),
  row('schedule', 'program1'),
  row('music_playlist', 'playlist1', { items: [{ path: '/home/pastor/private.mp3' }] }),
  row('setting', 'sidebar_configuration', { value: '{}' }),
  row('setting', 'search_synonyms', { value: '[]' }),
  row('setting', 'bible_reading_speed', { value: '1' }),
  row('setting', 'screen_links', { value: 'hashes' }),
  row('setting', 'song_sources_off', { value: '[]' }),
  row('role', 'team', { name: 'Team', permissions: ['songs.view'] }),
  row('role', 'office', { name: 'Office', permissions: ['users.view'] }),
]

beforeEach(async () => {
  const church = await registerChurch(createSyncStore(live.env), 'Church PC')
  churchId = church.churchId
  pc = church.serverToken
  await write(
    person('singer', ['songs.view']),
    person('reader', ['bible.view']),
    person('secretary', ['users.view', 'users.edit', 'songs.view']),
    person('teammate', [], { roleUuid: 'team' }),
    person('pastor', [], { isSuperAdmin: 1 }),
    ...LIBRARY
  )
})

test('a person who may see songs reads songs, and nothing else of the church', async () => {
  const { token } = await join('singer')
  const address = await addressOf(token)
  expect(address.pathSecret).toBeUndefined()
  expect(address.readUrl).not.toContain((await stateNow()).pathSecret)

  const { rows, named } = await readAll(address.readUrl)
  expect([...named].filter((key) => !key.startsWith('user:')).sort()).toEqual([
    'chord_version:chords1',
    'setting:search_synonyms',
    'setting:sidebar_configuration',
    'song:song1',
    'song_bookmark:songmark1',
    'song_bookmark_note:songnote1',
    'song_category:category1',
    'song_group:group1',
    'song_tag:tag1',
    'user_chord_choice:choice1',
  ])
  // Their own account whole, the others by name only.
  expect(rows.get('user:singer')).toMatchObject({ email: 'singer@church.test', permissions: ['songs.view'] })
  const pastor = rows.get('user:pastor')
  expect(pastor).toMatchObject({ name: 'Name of pastor', permissions: [], isSuperAdmin: 0 })
  expect(JSON.stringify([...rows.values()])).not.toContain('pastor@church.test')
})

test('no device reads a row of a kind its user may not, in the snapshot, the segments, the versions or the deletes', async () => {
  const permissions = [
    'songs.view', 'bible.view', 'programs.view', 'music.use', 'settings.view',
    'users.view', 'displays.view', 'control_room.view', 'song_key.view', 'chat.use',
  ]
  await compact(createSyncStore(live.env), churchId)
  await write(gone('schedule', 'program1'), gone('song', 'song1'), row('music_playlist', 'playlist2'))
  for (const permission of permissions) {
    const uuid = `only-${permission.replace('.', '-')}`
    await write(person(uuid, [permission]))
    await write(row('bible_bookmark', `later-${uuid}`), row('song', `later-${uuid}`))
    const { readUrl } = await addressOf((await join(uuid)).token)
    const { named, head } = await readAll(readUrl)
    const view = readView(await stateNow(), uuid)
    const refused = [...named].filter((key) => {
      const [type, id] = key.split(':') as [EntityType, string]
      return !view || !mayRead(view, type, id)
    })
    expect({ permission, refused }).toEqual({ permission, refused: [] })
    expect(head.view).toBeString()
    expect(named.has(`song:later-${uuid}`)).toBe(permission === 'songs.view')
    expect(named.has('schedule:program1')).toBe(permission === 'programs.view')
  }
})

test('the church PC and a super admin read everything', async () => {
  const whole = (await readAll((await addressOf((await join('pastor')).token)).readUrl)).named
  for (const { type, uuid } of LIBRARY) expect(whole).toContain(`${type}:${uuid}`)
  const { readUrl, pathSecret } = await addressOf(pc)
  expect(readUrl).toBe(`https://bucket.test/sync/${churchPrefix(churchId, pathSecret ?? '')}`)
})

test('a role’s rights count, and its people get that role and no other', async () => {
  const { rows } = await readAll((await addressOf((await join('teammate')).token)).readUrl)
  expect(rows.has('song:song1')).toBe(true)
  expect(rows.get('role:team')).toMatchObject({ permissions: ['songs.view'] })
  expect(rows.has('role:office')).toBe(false)
})

test('who chats sees who else may chat, by name, and nothing more of their rights', async () => {
  const other = person('other', ['chat.use', 'songs.edit'])
  await write(person('chatter', ['chat.use']), other)
  const seenBy = async (userId: string) =>
    (await readAll((await addressOf((await join(userId)).token)).readUrl)).rows
  const chats = await seenBy('chatter')
  expect(chats.get('user:other')).toMatchObject({ name: 'Name of other', permissions: ['chat.use'] })
  // The super admin chats too, but is not shown as one.
  expect(chats.get('user:pastor')).toMatchObject({ permissions: ['chat.use'], isSuperAdmin: 0 })
  expect(chats.get('user:singer')).toMatchObject({ permissions: [] })
  expect((await seenBy('singer')).get('user:other')).toMatchObject({ permissions: [] })
})

test('who opens programs without the song list reads the songs in them, and no other', async () => {
  const program = (uuid: string, ...songs: string[]) =>
    row('schedule', uuid, { title: uuid, items: songs.map((songUuid) => ({ itemType: 'song', songUuid })) })
  await write(row('song', 'played'), row('song', 'played-later'), row('song', 'never-played'))
  await write(program('sunday', 'played'), person('usher', ['programs.view']))
  const { readUrl } = await addressOf((await join('usher')).token)
  const songs = async () =>
    [...(await readAll(readUrl)).named].filter((key) => key.startsWith('song:')).sort()
  expect(await songs()).toEqual(['song:played'])

  // A song older than the program that plays it comes with that program's write.
  await write(program('sunday', 'played', 'played-later'))
  const { head } = await readAll(readUrl)
  const last = await get(`${readUrl}/${head.segments.at(-1)?.key}`)
  const { changes } = await gunzipJson<Segment>(await last.arrayBuffer())
  expect(changes.map(({ type, uuid, version }) => `${type}:${uuid}@${version > 0}`).sort()).toEqual([
    'schedule:sunday@true',
    'song:played-later@true',
    'song:played@true',
  ])
  await compact(createSyncStore(live.env), churchId)
  expect(await songs()).toEqual(['song:played', 'song:played-later'])
})

test('a program’s notes reach only who edits or runs it, also from its other versions', async () => {
  const items = [
    { itemType: 'song', songUuid: 'song1', note: 'secret: sing it twice' },
    { itemType: 'slide', slideType: 'blank', note: 'secret: the elder prays' },
  ]
  const readBy = async (uuid: string, ...permissions: string[]) => {
    await write(person(uuid, permissions))
    const { rows } = await readAll((await addressOf((await join(uuid)).token)).readUrl)
    return JSON.stringify(rows.get('schedule:sunday'))
  }
  const program = row('schedule', 'sunday', {
    title: 'Sunday',
    items,
    otherVersions: [{ id: 'v1', device: 'Phone', savedAt: 1, fields: { title: 'Old', items } }],
  })
  await write(program)
  // Once from the segments, once from the snapshot they are gathered in.
  for (const from of ['segments', 'snapshot']) {
    const singer = await readBy(`singer-${from}`, 'programs.view', 'songs.view', 'control_room.view')
    expect(singer).toContain('Sunday')
    expect(singer).toContain('blank')
    expect(singer).not.toContain('secret')
    // Left out, not empty: a device never takes it for an edit that cleared them.
    expect(singer).not.toContain('"note"')
    expect(await readBy(`editor-${from}`, 'programs.view', 'programs.edit')).toContain('the elder prays')
    expect(await readBy(`operator-${from}`, 'programs.view', 'control_room.control')).toContain('sing it twice')
    await compact(createSyncStore(live.env), churchId)
  }
})

test('a right given or taken away makes the device start over, with what it may read now', async () => {
  const { readUrl } = await addressOf((await join('singer')).token)
  const before = await readAll(readUrl)
  await write(row('song', 'song2'))
  const delta = (await readAll(readUrl)).head
  // Nothing about the rights: the next write alone brings it up to date.
  expect([...(delta.history ?? []), ...delta.segments].map((ref) => ref.seq)).toContain(before.head.seq + 1)
  expect(delta.view).toBe(before.head.view)

  await write(person('singer', ['programs.view']))
  await write(row('schedule', 'program2'))
  const after = await readAll(readUrl)
  expect(after.head.view).not.toBe(before.head.view)
  const caughtUp = [...(after.head.history ?? []), ...after.head.segments].map((ref) => ref.seq)
  expect(caughtUp).not.toContain(delta.seq + 1)
  expect(after.rows.has('schedule:program1')).toBe(true)
  expect(after.rows.has('schedule:program2')).toBe(true)
  expect(after.named.has('song:song1')).toBe(false)
  // The files it knew by name from before hold nothing for it any more.
  for (const ref of before.head.segments) {
    expect((await get(`${readUrl}/${ref.key}`)).status).toBe(404)
  }

  await compact(createSyncStore(live.env), churchId)
  expect((await readAll(readUrl)).named).toEqual(after.named)
})

test('a revoked device, a removed person or a made-up address reads nothing from the next request', async () => {
  const phone = await join('singer')
  const { readUrl } = await addressOf(phone.token)
  const { head } = await readAll(readUrl)
  const files = ['head.json', head.snapshot?.key ?? '', 'media/index.json']

  const forged = readUrl.replace(/[0-9a-f]$/, (last) => (last === '0' ? '1' : '0'))
  const other = await join('reader')
  for (const wrong of [forged, readUrl.replace(phone.deviceId, other.deviceId)]) {
    for (const file of files) expect((await get(`${wrong}/${file}`)).status).toBe(404)
  }

  await send(`/sync/churches/${churchId}/devices/${phone.deviceId}`, 'DELETE', pc)
  for (const file of files) expect((await get(`${readUrl}/${file}`)).status).toBe(404)

  const removed = (await addressOf(other.token)).readUrl
  expect((await get(`${removed}/head.json`)).status).toBe(200)
  await write(gone('user', 'reader'))
  expect((await get(`${removed}/head.json`)).status).toBe(404)
})

test('head.json is asked for again and answered 304, from any origin', async () => {
  const { readUrl } = await addressOf((await join('singer')).token)
  const first = await get(`${readUrl}/head.json`)
  expect(first.headers.get('Access-Control-Allow-Origin')).toBe('*')
  const etag = first.headers.get('ETag') ?? ''
  expect((await get(`${readUrl}/head.json`, { 'If-None-Match': etag })).status).toBe(304)
  await write(row('song', 'song3'))
  expect((await get(`${readUrl}/head.json`, { 'If-None-Match': etag })).status).toBe(200)
})

test('the pictures of what a person may see open; the gallery’s file names only with its permission', async () => {
  const { pathSecret } = await stateNow()
  const hash = 'a'.repeat(64)
  const prefix = `sync/${churchPrefix(churchId, pathSecret)}/media`
  live.s3.objects.set(`${prefix}/${hash}`, new Uint8Array([1, 2, 3]))
  live.s3.objects.set(
    `${prefix}/index.json`,
    new TextEncoder().encode(
      JSON.stringify({
        version: 2,
        media: { pic: { hash, size: 3, type: 'image/jpeg', name: 'Botez Ion.jpg' } },
        deleted: {},
        pending: { secretupload: { size: 1, type: 'image/png', expiresAt: 1 } },
      })
    )
  )
  const singer = (await addressOf((await join('singer')).token)).readUrl
  expect((await get(`${singer}/media/${hash}`)).status).toBe(200)
  const index = await (await get(`${singer}/media/index.json`)).text()
  expect(JSON.parse(index).media.pic.hash).toBe(hash)
  expect(index).not.toMatch(/Botez|secretupload/)

  await write(person('operator', ['displays.view']))
  const operator = (await addressOf((await join('operator')).token)).readUrl
  expect(await (await get(`${operator}/media/index.json`)).text()).toContain('Botez Ion.jpg')

  const reader = (await addressOf((await join('reader')).token)).readUrl
  expect((await get(`${reader}/media/${hash}`)).status).toBe(404)
  expect((await get(`${reader}/media/index.json`)).status).toBe(404)
})

test('the church PC’s Bibles open for who may open the Bible, and follow a move of the church’s path', async () => {
  const file = async (text: string) => {
    const bytes = await gzipJson({ text })
    return { bytes, hash: await sha256Hex(bytes) }
  }
  const [ours, dropped] = [await file('Cornilescu'), await file('Another')]
  const bibles = [ours, dropped].map(({ hash, bytes }, at) => ({
    id: at + 1,
    name: `Bible ${at}`,
    abbreviation: `B${at}`,
    language: 'ro',
    hash,
    size: bytes.length,
  }))
  const path = `/sync/churches/${churchId}/bibles`
  const publish = async (list: typeof bibles, token = pc) => send(path, 'POST', token, { bibles: list })
  const store = (hash: string, bytes: Uint8Array<ArrayBuffer>, token = pc) =>
    app.request(
      `${path}/${hash}`,
      { method: 'PUT', body: bytes, headers: { Authorization: `Bearer ${token}` } },
      live.env
    )
  await write(person('reader', ['bible.view']))
  const reader = await join('reader')
  const { readUrl } = await addressOf(reader.token)
  const listed = async (url = readUrl) =>
    ((await (await get(`${url}/bibles/index.json`)).json()) as { bibles: typeof bibles }).bibles

  // Nothing is listed before its file is there.
  expect(await (await publish(bibles)).json()).toEqual({ missing: [ours.hash, dropped.hash] })
  expect(await listed()).toEqual([])
  expect((await store(ours.hash, dropped.bytes)).status).toBe(400)
  for (const { hash, bytes } of [ours, dropped]) expect((await store(hash, bytes)).status).toBe(204)
  expect(await (await publish(bibles)).json()).toEqual({ missing: [] })
  expect(await listed()).toEqual(bibles)
  const read = await get(`${readUrl}/bibles/${ours.hash}`)
  expect(await gunzipJson<{ text: string }>(await read.arrayBuffer())).toEqual({ text: 'Cornilescu' })

  // Only the church PC says which they are, only who may open the Bible reads them.
  expect((await publish([], reader.token)).status).toBe(403)
  expect((await store(ours.hash, ours.bytes, reader.token)).status).toBe(403)
  const singer = (await addressOf((await join('singer')).token)).readUrl
  expect((await get(`${singer}/bibles/index.json`)).status).toBe(403)
  expect((await get(`${singer}/bibles/${ours.hash}`)).status).toBe(404)

  expect((await publish([bibles[0]])).status).toBe(200)
  expect((await get(`${readUrl}/bibles/${dropped.hash}`)).status).toBe(404)
  const { deviceId } = await join('singer')
  const before = (await stateNow()).pathSecret
  expect((await send(`/sync/churches/${churchId}/devices/${deviceId}`, 'DELETE', pc)).status).toBe(200)
  expect((await stateNow()).pathSecret).not.toBe(before)
  expect(await listed()).toEqual([bibles[0]])
  expect((await get(`${readUrl}/bibles/${ours.hash}`)).status).toBe(200)
})

test('a church from before is moved off the path its devices shared, once', async () => {
  const store = createSyncStore(live.env)
  const { token } = await join('singer')
  await updateChurch(store, churchId, async (state) => {
    delete state.ownReadAddresses
    return { next: state, result: null }
  })
  const shared = (await stateNow()).pathSecret
  const { readUrl } = await addressOf(token)
  const moved = await stateNow()
  expect(moved.pathSecret).not.toBe(shared)
  expect([...live.s3.objects.keys()].filter((key) => key.includes(shared))).toEqual([])
  expect((await readAll(readUrl)).rows.has('song:song1')).toBe(true)

  await addressOf(token)
  expect((await stateNow()).pathSecret).toBe(moved.pathSecret)
})

test('nobody makes a device for a person who may do more than they', async () => {
  const secretary = (await join('secretary')).token
  expect((await join('pastor', secretary)).status).toBe(403)
  expect((await join('reader', secretary)).status).toBe(403)
  expect((await join('singer', secretary)).status).toBe(201)
  expect((await join('secretary', secretary)).status).toBe(201)
  expect((await join('pastor', (await join('pastor')).token)).status).toBe(201)
})
