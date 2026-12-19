import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * Song lyrics moved from centred to left (like the Bible) and the "Amin" to
 * the bottom right. On upgrade, a screen still on the old centred factory
 * design gets the new one; a screen whose song design someone changed keeps
 * it. This takes a fresh install back to the old factory design (Main,
 * Kiosk) with a customised Live Stream, starts the new version on it, then
 * checks a centre chosen afterwards survives another restart.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const LYRIC_KINDS = ['song', 'song_first_slide', 'song_last_slide']
const AMEN_KINDS = ['song', 'song_last_slide']
const CUSTOM_FONT_SIZE = 90
const CUSTOM_AMEN_COLOR = '#ff0000'

type Layouts = Record<
  string,
  Record<string, { style: Record<string, unknown> } | undefined>
>

let server: ExtraServer
let api: APIRequestContext
const screenIds: Record<string, number> = {}

function centre(layouts: Layouts) {
  for (const kind of LYRIC_KINDS) {
    const mainText = layouts[kind]?.mainText
    if (mainText) mainText.style.alignment = 'center'
  }
  for (const kind of AMEN_KINDS) {
    const amen = layouts[kind]?.amen
    if (amen) amen.style.alignment = 'center'
  }
}

/** Main and Kiosk on the old factory design; Live Stream's songs changed. */
function toOldFactory(databasePath: string) {
  const db = new DatabaseSync(databasePath)
  try {
    const screens = db
      .prepare('SELECT id, name, template_id FROM screens')
      .all() as { id: number; name: string; template_id: number }[]
    for (const screen of screens) {
      screenIds[screen.name] = screen.id
      if (!['Main', 'Kiosk', 'Live Stream'].includes(screen.name)) continue
      const row = db
        .prepare('SELECT layouts FROM slide_templates WHERE id = ?')
        .get(screen.template_id) as { layouts: string }
      const layouts = JSON.parse(row.layouts) as Layouts
      centre(layouts)
      if (screen.name === 'Live Stream') {
        for (const kind of LYRIC_KINDS) {
          layouts[kind]!.mainText!.style.maxFontSize = CUSTOM_FONT_SIZE
        }
        for (const kind of AMEN_KINDS) {
          layouts[kind]!.amen!.style.color = CUSTOM_AMEN_COLOR
        }
      }
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        screen.template_id,
      )
    }
    db.prepare(
      "DELETE FROM app_settings WHERE key = 'align_factory_song_slides_v1'",
    ).run()
  } finally {
    db.close()
  }
}

async function songLayouts(name: string): Promise<Layouts> {
  const response = await api.get(`/api/screens/${screenIds[name]}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.contentConfigs
}

function alignments(layouts: Layouts) {
  return {
    lyrics: LYRIC_KINDS.map((kind) => layouts[kind]?.mainText?.style.alignment),
    amen: AMEN_KINDS.map((kind) => layouts[kind]?.amen?.style.alignment),
  }
}

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start()
  await server.stop()
  toOldFactory(server.databasePath)
  await server.start()
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
})

test('the factory song design moves to left lyrics and a right Amin, never a customised one', async () => {
  await test.step('a screen on the old factory design gets left lyrics and a right Amin', async () => {
    expect(server.log).toContain(
      'Aligned the factory song slides of 2 template(s)',
    )
    for (const name of ['Main', 'Kiosk']) {
      expect(alignments(await songLayouts(name)), name).toEqual({
        lyrics: ['left', 'left', 'left'],
        amen: ['right', 'right'],
      })
    }
  })

  await test.step('a customised song design stays centred', async () => {
    const layouts = await songLayouts('Live Stream')
    expect(alignments(layouts)).toEqual({
      lyrics: ['center', 'center', 'center'],
      amen: ['center', 'center'],
    })
    expect(layouts.song.mainText?.style.maxFontSize).toBe(CUSTOM_FONT_SIZE)
  })

  await test.step('a centre chosen after the migration survives a restart', async () => {
    const id = screenIds.Main
    const song = (await songLayouts('Main')).song
    song.mainText!.style.alignment = 'center'
    const saved = await api.put(`/api/screens/${id}/config/song`, {
      data: { config: song },
    })
    expect(saved.ok()).toBeTruthy()

    await api.dispose()
    await server.stop()
    await server.start()
    api = await server.adminRequest()

    expect(server.log).not.toContain('Aligned the factory song slides')
    const after = await songLayouts('Main')
    expect(after.song.mainText?.style.alignment).toBe('center')
  })
})
