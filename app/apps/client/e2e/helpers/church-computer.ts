import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect } from '@playwright/test'

import { ExtraServer } from './extra-server'
import { releasedAppDir } from './released-app'

type Fields = Record<string, unknown>

/**
 * The app's song libraries are fetched from nowhere: a minute after its start
 * a computer would add 25,000 songs of theirs, and each sync would carry them.
 */
const NO_SONG_UPDATES = {
  CHURCH_HUB_SONG_SOURCES_RELEASE_URL: 'http://127.0.0.1:9',
}

/** A computer of the church: a server, its database, and its admin's requests. */
export class ChurchComputer {
  readonly server: ExtraServer
  private readonly thisApp: string
  api!: APIRequestContext

  constructor(
    portOffset: 600 | 601,
    private readonly env: () => Record<string, string>,
  ) {
    this.server = new ExtraServer(portOffset)
    this.thisApp = this.server.appDir
  }

  /** `version`: a released one; none: this checkout's. */
  async start(version?: string): Promise<void> {
    this.server.appDir = version ? releasedAppDir(version) : this.thisApp
    await this.server.start({ ...NO_SONG_UPDATES, ...this.env() })
    await this.api?.dispose()
    // An older version has no notices of an update to close.
    this.api = await this.server.adminRequest({ showsUpdate: true })
  }

  /** Its first start, on a library of a few songs instead of the seeded one. */
  async startSmall(version?: string): Promise<void> {
    await this.start(version)
    await this.server.crash()
    this.change((db) => {
      db.exec('PRAGMA foreign_keys = ON')
      db.exec('UPDATE sync_state SET applying = 1')
      db.exec(
        'DELETE FROM songs WHERE id NOT IN (SELECT id FROM songs ORDER BY id LIMIT 5)',
      )
      db.exec('UPDATE sync_state SET applying = 0')
      db.exec('DELETE FROM sync_tombstones')
      db.exec('DELETE FROM sync_pending')
    })
  }

  change<T>(work: (db: DatabaseSync) => T): T {
    const db = new DatabaseSync(this.server.databasePath)
    db.exec('PRAGMA busy_timeout = 8000')
    try {
      return work(db)
    } finally {
      db.close()
    }
  }

  all(sql: string, ...values: (string | number)[]): Fields[] {
    return this.change((db) => db.prepare(sql).all(...values)).map((row) => ({
      ...(row as Fields),
    }))
  }

  pending = () => this.all('SELECT entity_uuid FROM sync_pending').length

  async syncNow(): Promise<string | null> {
    const { error } = await (await this.api.post('/api/sync/now')).json()
    return error ?? null
  }

  /** Until its edits are sent; what the church had is read by then. */
  async synced(): Promise<void> {
    await expect
      .poll(async () => (await this.syncNow()) ?? this.pending(), {
        timeout: 60_000,
      })
      .toBe(0)
    // One more round: the first may have ended before the last edit's.
    expect(await this.syncNow()).toBeNull()
  }

  async save(path: string, data: Fields): Promise<{ id: number }> {
    const saved = await this.api.post(path, { data })
    expect(saved.ok(), await saved.text()).toBe(true)
    return (await saved.json()).data
  }

  /**
   * Until an edit made now is later than the row's last one: the newest wins,
   * and the times count whole seconds.
   */
  async aSecondAfter(table: string, uuid: string): Promise<void> {
    await expect
      .poll(
        () =>
          this.all(
            `SELECT unixepoch() - updated_at AS age FROM ${table} WHERE uuid = ?`,
            uuid,
          )[0]?.age,
      )
      .toBeGreaterThan(0)
  }

  uuid = (table: string, id: number) =>
    this.all(`SELECT uuid FROM ${table} WHERE id = ?`, id)[0]?.uuid as string

  id = (table: string, uuid: string) =>
    this.all(`SELECT id FROM ${table} WHERE uuid = ?`, uuid)[0]?.id as number
}

export const slides = (...verses: string[]) =>
  verses.map((verse, sortOrder) => ({ content: `<p>${verse}</p>`, sortOrder }))

export async function addProgram(computer: ChurchComputer, title: string) {
  const { id } = await computer.save('/api/schedules', { title })
  for (const slideContent of ['welcome', 'timer']) {
    await computer.save(`/api/schedules/${id}/items`, {
      slideType: 'announcement',
      slideContent,
    })
  }
  return { id, uuid: computer.uuid('schedules', id) }
}

/** Gives a program's timer the settings only newer versions know. */
export const setTimer = (computer: ChurchComputer, programId: number) =>
  computer.change((db) =>
    db
      .prepare(
        `UPDATE schedule_items SET item_config = '{"minutes":5}', advance_seconds = 30
          WHERE schedule_id = ? AND slide_content = 'timer'`,
      )
      .run(programId),
  )

export const timer = (computer: ChurchComputer, programUuid: string) =>
  computer.all(
    `SELECT item_config AS config, advance_seconds AS seconds FROM schedule_items
      WHERE slide_content = 'timer' AND schedule_id = ?`,
    computer.id('schedules', programUuid),
  )
/** Puts a blank screen after a program's first entry, and a note on its last. */
export async function addNotes(computer: ChurchComputer, programId: number) {
  const [welcome, last] = computer.all(
    'SELECT id FROM schedule_items WHERE schedule_id = ? ORDER BY sort_order',
    programId,
  )
  await computer.save(`/api/schedules/${programId}/items`, {
    slideType: 'blank',
    note: 'Prayer',
    afterItemId: welcome?.id,
  })
  const noted = await computer.api.put(
    `/api/schedules/${programId}/items/${last?.id}/note`,
    { data: { note: 'Ana reads' } },
  )
  expect(noted.ok(), await noted.text()).toBe(true)
}

export const notes = (computer: ChurchComputer, programUuid: string) =>
  computer.all(
    `SELECT slide_type AS type, note FROM schedule_items
      WHERE schedule_id = ? ORDER BY sort_order`,
    computer.id('schedules', programUuid),
  )
export const NOTES_ADDED = [
  { type: 'announcement', note: null },
  { type: 'blank', note: 'Prayer' },
  { type: 'announcement', note: 'Ana reads' },
]

export const TIMER_SET = [{ config: '{"minutes":5}', seconds: 30 }]

export const songRow = (computer: ChurchComputer, uuid: string) =>
  computer.all(
    'SELECT title, alternate_titles AS names FROM songs WHERE uuid = ?',
    uuid,
  )[0]
