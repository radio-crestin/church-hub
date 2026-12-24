import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * The song's title and key take the Bible reference's colour, and the stage's
 * title moves to the bottom (CH-371). The upgrade changes a saved screen only
 * where it still holds the old default: what a church chose stays, a title
 * that is off stays off, and it runs once.
 */

const MIGRATION_KEY = 'song_title_key_in_reference_color_v1'
const GOLD = '#f4c86a'
const OLD_TITLE_COLOR = '#cbd3de'

interface Element {
  constraints: Record<string, { enabled: boolean; value: number; unit: string }>
  size: Record<string, unknown>
  style: Record<string, unknown>
  hidden?: boolean
}
type Layouts = Record<string, Record<string, Element>>

const box = (top: number, right: number, bottom: number, left: number) => ({
  constraints: Object.fromEntries(
    Object.entries({ top, right, bottom, left }).map(([side, value]) => [
      side,
      { enabled: true, value, unit: '%' },
    ]),
  ),
  size: {
    width: 100 - left - right,
    widthUnit: '%',
    height: 100 - top - bottom,
    heightUnit: '%',
  },
})
const placeOf = (element: Element) =>
  Object.fromEntries(
    Object.entries(element.constraints).map(([side, { value }]) => [
      side,
      value,
    ]),
  )

test.describe('the upgrade of saved screens', () => {
  test.describe.configure({ timeout: 300_000 })

  let server: ExtraServer
  let api: APIRequestContext

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start()
    api = await server.adminRequest()
  })

  test.afterAll(async () => {
    await api?.dispose()
    await server?.dispose()
  })

  const templates = (db: DatabaseSync) =>
    new Map(
      (
        db
          .prepare(
            'SELECT s.name, t.id, t.layouts FROM screens s JOIN slide_templates t ON t.id = s.template_id',
          )
          .all() as { name: string; id: number; layouts: string }[]
      ).map((row) => [
        row.name,
        { id: row.id, layouts: JSON.parse(row.layouts) as Layouts },
      ]),
    )

  /** Restarts the server on the database `change` left. */
  async function restartAfter(change: (db: DatabaseSync) => void) {
    await api.dispose()
    await server.stop()
    const db = new DatabaseSync(server.databasePath)
    try {
      change(db)
    } finally {
      db.close()
    }
    await server.start()
    api = await server.adminRequest()
  }

  function saved(): Map<string, { id: number; layouts: Layouts }> {
    const db = new DatabaseSync(server.databasePath, { readOnly: true })
    try {
      return templates(db)
    } finally {
      db.close()
    }
  }

  test('changes old defaults once, and nothing a church chose', async () => {
    const written = new Map<string, Layouts>()
    await restartAfter((db) => {
      const all = templates(db)
      const layoutsOf = (name: string) => {
        const found = all.get(name)
        expect(found, name).toBeTruthy()
        return found!.layouts
      }

      // As v0.1.118 left a stage nobody changed: a grey title at the top, off
      const stage = layoutsOf('Stage')
      Object.assign(stage.song.songTitle, box(3, 32, 89, 30))
      Object.assign(stage.song.songTitle.style, {
        color: OLD_TITLE_COLOR,
        alignment: 'center',
        verticalAlignment: 'middle',
      })

      // A projector older than the factory design: its key white, and its
      // Bible reference in the church's own yellow
      const main = layoutsOf('Main')
      main.song.songTitle.style.color = OLD_TITLE_COLOR
      main.song.songTitle.hidden = false
      main.bible.referenceText.style.color = '#ffe100'
      for (const kind of ['song', 'song_first_slide']) {
        Object.assign(main[kind].songKey.style, {
          color: '#ffffff',
          fontFamily: 'system-ui',
        })
      }

      // One the church designed: its own title colour and place, and a key
      // made white in today's font
      const chosen = layoutsOf('Kiosk')
      Object.assign(chosen.song.songTitle, box(5, 32, 89, 30))
      chosen.song.songTitle.style.color = '#00ff88'
      for (const kind of ['song', 'song_first_slide'])
        chosen[kind].songKey.style.color = '#ffffff'

      for (const name of ['Stage', 'Main', 'Kiosk']) {
        const { id, layouts } = all.get(name)!
        written.set(name, structuredClone(layouts))
        db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
          JSON.stringify(layouts),
          id,
        )
      }
      db.prepare('DELETE FROM app_settings WHERE key = ?').run(MIGRATION_KEY)
    })

    const after = saved()
    const now = (name: string) => after.get(name)!.layouts

    const stageTitle = now('Stage').song.songTitle
    expect(stageTitle.style).toMatchObject({ color: GOLD, alignment: 'left' })
    expect(placeOf(stageTitle)).toEqual({
      top: 70,
      right: 52,
      bottom: 23,
      left: 4,
    })
    expect(stageTitle.hidden).toBe(true)

    // The church's own yellow; nothing else of the screen changed
    const main = structuredClone(written.get('Main')!)
    main.song.songTitle.style.color = '#ffe100'
    main.song.songKey.style.color = '#ffe100'
    main.song_first_slide.songKey.style.color = '#ffe100'
    expect(now('Main')).toEqual(main)

    expect(now('Kiosk')).toEqual(written.get('Kiosk'))

    // Old defaults put back by hand after the upgrade are a choice now
    await restartAfter((db) => {
      const { id, layouts } = templates(db).get('Stage')!
      layouts.song.songTitle.style.color = OLD_TITLE_COLOR
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        id,
      )
    })
    expect(saved().get('Stage')!.layouts.song.songTitle.style.color).toBe(
      OLD_TITLE_COLOR,
    )
    expect(saved().get('Main')!.layouts).toEqual(main)
  })

  test('moves a stage title out from behind the next slide', async () => {
    await restartAfter((db) => {
      const { id, layouts } = templates(db).get('Stage')!
      // What a stage saved before the title existed was filled in with
      Object.assign(layouts.song.songTitle, box(91.5, 56, 2.5, 3))
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        id,
      )
      db.prepare('DELETE FROM app_settings WHERE key = ?').run(MIGRATION_KEY)
    })
    expect(placeOf(saved().get('Stage')!.layouts.song.songTitle).top).toBe(70)
    // The projector's own title has that place by design
    expect(placeOf(saved().get('Main')!.layouts.song.songTitle).top).toBe(91.5)
  })

  test('starts whatever a saved design holds, and still updates the others', async () => {
    const broken = [
      '{"song":{"songTitle":{"style":{"color":1}}}}',
      '{"bible":{"referenceText":{"style":{"color":{}}}},"song":{"songTitle":{"style":{"color":"#cbd3de"}}}}',
      '{"song":{"songTitle":{"style":"red"},"songKey":{"style":7}}}',
      'null',
      'not json',
    ]
    const ids: number[] = []
    await restartAfter((db) => {
      const { id, layouts } = templates(db).get('Main')!
      layouts.song.songTitle.style.color = OLD_TITLE_COLOR
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        id,
      )
      for (const [i, text] of broken.entries()) {
        const added = db
          .prepare('INSERT INTO slide_templates (name, layouts) VALUES (?, ?)')
          .run(`Broken ${i}`, text)
        ids.push(Number(added.lastInsertRowid))
      }
      db.prepare('DELETE FROM app_settings WHERE key = ?').run(MIGRATION_KEY)
    })
    // It answers again (restartAfter waits for that), with the good one updated
    const db = new DatabaseSync(server.databasePath, { readOnly: true })
    const layoutsOf = (id: number) =>
      db.prepare('SELECT layouts FROM slide_templates WHERE id = ?').get(id)
        ?.layouts
    expect(ids.map(layoutsOf)).toEqual(broken)
    const { layouts } = templates(db).get('Main')!
    expect(layouts.song.songTitle.style.color).toBe('#ffe100')
    db.close()
  })
})
