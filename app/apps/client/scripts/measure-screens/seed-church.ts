/**
 * A made-up church of a real one's size (docs/test-machine.md) on a fresh
 * install, which brings its own ~26,000 songs and Bibles: 54 programs of ten
 * items, 5 users, 4 screens, 456 music files, a Gallery of a few hundred
 * photos and videos, a season of sung songs, bookmarks, a chat and webhooks.
 *
 *   bun scripts/measure-screens/seed-church.ts <work dir> <port>
 */

import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { Api } from './api'
import { layOutInstall, startInstalledApp } from './installed-app'
import { Database } from 'bun:sqlite'

const PROGRAMS = 54
const ITEMS_PER_PROGRAM = 10
const MUSIC_FILES = 456
const PHOTOS = 260
const VIDEOS = 40
const SUNG_SONGS = 300
const CHAT_MESSAGES = 300

const [workDir, portArg] = process.argv.slice(2)
if (!workDir || !portArg)
  throw new Error('usage: seed-church.ts <work dir> <port>')
const dataDir = join(workDir, 'church')
const installRoot = join(workDir, 'install')

const ffmpeg = (...args: string[]) =>
  execFileSync(
    join(installRoot, 'usr/bin/church-hub-ffmpeg'),
    ['-hide_banner', '-loglevel', 'error', '-y', ...args],
    { stdio: 'pipe', timeout: 300_000 },
  )

/** Photos as a phone takes them (12 MP) and full HD videos of a few minutes. */
function seedGallery() {
  const media = join(dataDir, 'media/backgrounds')
  const made = join(workDir, 'made')
  mkdirSync(media, { recursive: true })
  mkdirSync(made, { recursive: true })
  const photos = Array.from({ length: 13 }, (_, i) => {
    const file = join(made, `photo-${i}.jpg`)
    if (existsSync(file)) return file
    ffmpeg(
      ...[
        '-f',
        'lavfi',
        '-i',
        `gradients=s=4032x3024:seed=${i + 1}:nb_colors=6`,
      ],
      ...['-vf', 'noise=alls=18:allf=t', '-frames:v', '1', '-q:v', '4', file],
    )
    return file
  })
  const videos = Array.from({ length: 4 }, (_, i) => {
    const file = join(made, `video-${i}.webm`)
    if (existsSync(file)) return file
    ffmpeg(
      ...['-f', 'lavfi', '-i', `gradients=s=1920x1080:r=25:seed=${i + 40}`],
      ...['-vf', 'noise=alls=12:allf=t', '-t', '20', '-c:v', 'libvpx'],
      ...[
        '-b:v',
        '8M',
        '-deadline',
        'realtime',
        '-cpu-used',
        '8',
        '-pix_fmt',
        'yuv420p',
        file,
      ],
    )
    return file
  })
  for (let i = 0; i < PHOTOS; i++)
    linkSync(photos[i % photos.length], join(media, `${randomUUID()}.jpg`))
  for (let i = 0; i < VIDEOS; i++)
    linkSync(videos[i % videos.length], join(media, `${randomUUID()}.webm`))
}

async function seedMusic(api: Api) {
  const folder = join(workDir, 'music')
  mkdirSync(folder, { recursive: true })
  const first = join(folder, 'track-000.mp3')
  ffmpeg(
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=330:duration=60',
    '-b:a',
    '64k',
    first,
  )
  for (let i = 1; i < MUSIC_FILES; i++)
    linkSync(first, join(folder, `track-${String(i).padStart(3, '0')}.mp3`))
  const { id } = await api.post<{ id: number }>('/api/music/folders', {
    path: folder,
    name: 'Negative',
  })
  await api.post(`/api/music/folders/${id}/sync`)
}

const PASSAGE = {
  bookCode: 'JHN',
  bookName: 'Ioan',
  startChapter: 3,
  startVerse: 16,
  endChapter: 3,
  endVerse: 18,
}

async function seedPrograms(api: Api, songIds: number[]) {
  const [bible] = await api.get<{ id: number }[]>('/api/bible/translations')
  await inParallel(PROGRAMS, async (p) => {
    const { id } = await api.post<{ id: number }>('/api/schedules', {
      title: `Duminică, programul ${p + 1}`,
    })
    for (let i = 0; i < ITEMS_PER_PROGRAM; i++) {
      const songId = songIds[(p * ITEMS_PER_PROGRAM + i * 37) % songIds.length]
      await api.post(
        `/api/schedules/${id}/items`,
        i === 3
          ? { biblePassage: { ...PASSAGE, translationId: bible.id } }
          : i === 7
            ? {
                slideType: 'announcement',
                slideContent: '<p>Joi, la ora 19:00, seară de rugăciune</p>',
              }
            : { songId },
      )
    }
  })
}

async function seedSungSongs(api: Api, songIds: number[]) {
  for (const songId of songIds.slice(0, SUNG_SONGS))
    await api.post('/api/presentation/temporary-song', {
      songId,
      slideIndex: 0,
    })
  for (let i = 0; i < 60; i++)
    await api.post('/api/presentation/temporary-bible', {
      verseId: 9138 + i,
      reference: `Ioan 3:${1 + i}`,
      text: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
      translationAbbreviation: 'VDC',
      bookName: 'Ioan',
      translationId: 1,
      bookId: 43,
      bookCode: 'JHN',
      chapter: 3,
      currentVerseIndex: i,
    })
  await api.post('/api/presentation/stop')
  await inParallel(40, (i) =>
    api.post('/api/song-bookmarks', { songId: songIds[i * 5] }),
  )
}

async function seedPeople(api: Api) {
  for (const name of ['Ana', 'Daniel', 'Maria', 'Petru'])
    await api.post('/api/users', { name, permissions: ['songs.view'] })
  for (const [name, type] of [
    ['Proiector', 'primary'],
    ['Scenă', 'stage'],
    ['Transmisie', 'livestream'],
    ['Chioșc', 'kiosk'],
  ])
    await api.post('/api/screens', { name, type })
  const [room] = await api.get<{ id: number }[]>('/api/chat/rooms')
  for (let i = 0; i < 5; i++)
    await api.post(`/api/chat/rooms/${room.id}/messages`, {
      text: `Mesajul ${i + 1}: cântarea de deschidere rămâne în Sol major`,
    })
  for (const n of [1, 2])
    await api.post('/api/webhooks', {
      name: `Afișaj ${n}`,
      url: `http://127.0.0.1:9/hook-${n}`,
      events: ['song.shown'],
    })
}

/** The rest of the chat, straight into the database: the API takes a few a minute. */
function seedChatHistory() {
  const db = new Database(join(dataDir, 'app.db'))
  db.run(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO chat_messages (sender_id, sender_name, text, created_at, room_id)
     SELECT m.sender_id, m.sender_name, m.text, m.created_at + n.i, m.room_id
     FROM n JOIN (SELECT * FROM chat_messages ORDER BY id LIMIT 1) m`,
    [CHAT_MESSAGES],
  )
  db.close()
}

async function inParallel(count: number, run: (i: number) => Promise<unknown>) {
  let next = 0
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < count) await run(next++)
    }),
  )
}

async function step(name: string, run: () => unknown) {
  const from = Date.now()
  await run()
  process.stdout.write(
    `${name}: ${((Date.now() - from) / 1000).toFixed(1)} s\n`,
  )
}

for (const old of ['church', 'install', 'music'])
  rmSync(join(workDir, old), { recursive: true, force: true })
mkdirSync(workDir, { recursive: true })
await step('install laid out', () => layOutInstall(installRoot))
await step('gallery', seedGallery)
const app = await startInstalledApp({
  installRoot,
  dataDir,
  port: Number(portArg),
})
try {
  const api = new Api(app.url)
  await api.signIn()
  const page = await api.get<{ songs: { id: number }[]; total: number }>(
    '/api/songs?limit=600',
  )
  const songIds = page.songs.map((song) => song.id)
  await step('people, screens, chat', () => seedPeople(api))
  await step('programs', () => seedPrograms(api, songIds))
  await step('music', () => seedMusic(api))
  await step('sung songs and verses', () => seedSungSongs(api, songIds))
  process.stdout.write(`${page.total} songs\n`)
} finally {
  await app.stop()
}
seedChatHistory()
