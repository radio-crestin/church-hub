import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * T-420: up to v0.1.119 one switch, `description_chapters`, listed every song
 * and verse in the YouTube description. On upgrade, who had it on lists the
 * verses only; who had it off keeps everything off.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

/** With a divider of the operator's own, which is no list of Church Hub's. */
const WRITTEN = 'Biserica Exemplu\n\n———\n\nVă așteptăm!'
const LISTED =
  '\n\n0:00 Ce mare ești\n4:05 Ioan 3:16\n\n———\n\nCe mare ești\nO, Doamne mare'

const server = new ExtraServer()

/** The YouTube settings as v0.1.119 saved them, with its switch on or off. */
function toOldVersion(chapters: 0 | 1) {
  const db = new DatabaseSync(server.databasePath)
  try {
    for (const column of [
      'description_verses',
      'description_songs',
      'timeline_verses',
      'timeline_songs',
    ]) {
      db.exec(`ALTER TABLE youtube_config DROP COLUMN ${column}`)
    }
    db.exec(
      'ALTER TABLE youtube_config ADD COLUMN description_chapters INTEGER NOT NULL DEFAULT 1',
    )
    db.prepare(
      'UPDATE youtube_config SET description_chapters = ?, description = ?',
    ).run(chapters, WRITTEN + LISTED)
  } finally {
    db.close()
  }
}

async function readConfig() {
  const api = await server.adminRequest()
  try {
    const response = await api.get('/api/livestream/youtube/config')
    expect(response.ok(), await response.text()).toBe(true)
    return (await response.json()).data
  } finally {
    await api.dispose()
  }
}

test.beforeAll(async () => {
  await server.start()
  await readConfig()
  await server.stop()
})

test.afterAll(() => server.dispose())

for (const [name, chapters] of [
  ['off keeps the verses and the songs off', 0],
  ['on lists the verses, no longer the songs', 1],
] as const) {
  test(`the old switch ${name}`, async () => {
    toOldVersion(chapters)
    // Started twice: the migration runs at every start.
    for (let start = 0; start < 2; start++) {
      await server.start()
      expect(await readConfig()).toMatchObject({
        description: WRITTEN,
        descriptionVerses: chapters === 1,
        descriptionSongs: false,
        timelineVerses: chapters === 1,
        timelineSongs: false,
      })
      await server.stop()
    }
  })
}
