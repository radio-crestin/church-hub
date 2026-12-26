import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { label } from './helpers/background-media'
import { ExtraServer } from './helpers/extra-server'

/**
 * Chords are shown per screen (`showChords`), not per template, and a new
 * install has a "Chords" screen for the musicians: a stage screen with the
 * switch on, closed and not opening at start, drawn with the bundled Chords
 * theme. On upgrade, a screen whose template showed chords keeps showing
 * them, the template's chord size in px becomes a share of the lyrics size
 * (`chordScale`), and the Chords screen is added once: one deleted stays
 * deleted. The switch is in Settings → Screens and in the screen editor.
 */

interface SongLayout {
  displayChords?: boolean
  chordFontSize?: number
  chordScale?: number
  mainText: { style: { maxFontSize: number } }
  songTitle?: { hidden?: boolean }
}

interface Screen {
  id: number
  name: string
  type: string
  isActive: boolean
  openOnStartup: boolean
  showChords: boolean
  monitorNames: string[]
  templateId: number
  contentConfigs: { song: SongLayout }
  nextSlideConfig: { enabled: boolean }
}

async function screens(api: APIRequestContext): Promise<Screen[]> {
  const response = await api.get('/api/screens')
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data
}

async function readScreen(api: APIRequestContext, id: number): Promise<Screen> {
  const response = await api.get(`/api/screens/${id}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data
}

async function screenNamed(api: APIRequestContext, name: string) {
  const found = (await screens(api)).find((screen) => screen.name === name)
  return found ? readScreen(api, found.id) : undefined
}

test.describe('The default Chords screen and the chords migration', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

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

  async function restart(change?: (db: DatabaseSync) => void) {
    await api.dispose()
    await server.stop()
    if (change) {
      const db = new DatabaseSync(server.databasePath)
      try {
        change(db)
      } finally {
        db.close()
      }
    }
    await server.start()
    api = await server.adminRequest()
  }

  test('a new install has a quiet Chords screen with chords on; the others have them off', async () => {
    const chords = await screenNamed(api, 'Chords')
    expect(chords, 'the default Chords screen').toBeTruthy()
    expect(chords).toMatchObject({
      type: 'stage',
      showChords: true,
      isActive: false,
      openOnStartup: false,
    })
    const song = chords!.contentConfigs.song
    expect(song.chordScale).toBe(0.6)
    expect(song).not.toHaveProperty('displayChords')
    expect(song.songTitle?.hidden).toBe(false)
    expect(chords!.nextSlideConfig.enabled).toBe(true)

    const others = (await screens(api)).filter((s) => s.id !== chords!.id)
    expect(others.length).toBeGreaterThan(0)
    for (const screen of others)
      expect(screen.showChords, screen.name).toBe(false)

    const templates = (await (await api.get('/api/slide-templates')).json())
      .data as { bundledKey: string | null }[]
    expect(templates.map((t) => t.bundledKey)).toContain('chords')
  })

  test("an upgrade moves a template's chords to its screens, converts the chord size, adds the Chords screen once and keeps each screen's monitor", async () => {
    const main = (await screenNamed(api, 'Main'))!
    const stage = (await screenNamed(api, 'Stage'))!
    const lyricsSize = main.contentConfigs.song.mainText.style.maxFontSize
    const chordPx = Math.round(0.6 * lyricsSize * 0.7)

    // The database as the version before: chords on Main's template, a size
    // too big on Stage's, no switch on the screens and no Chords screen, and
    // one monitor for each screen instead of a list (CH-385).
    await restart((db) => {
      db.exec('ALTER TABLE screens ADD COLUMN monitor_name TEXT')
      db.exec('ALTER TABLE screens DROP COLUMN monitor_names')
      db.prepare('UPDATE screens SET monitor_name = ? WHERE id = ?').run(
        'HDMI-1',
        main.id,
      )
      const setSong = (templateId: number, changes: Partial<SongLayout>) => {
        const row = db
          .prepare('SELECT layouts FROM slide_templates WHERE id = ?')
          .get(templateId) as { layouts: string }
        const layouts = JSON.parse(row.layouts)
        delete layouts.song.chordScale
        Object.assign(layouts.song, changes)
        db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
          JSON.stringify(layouts),
          templateId,
        )
      }
      setSong(main.templateId, { displayChords: true, chordFontSize: chordPx })
      setSong(stage.templateId, { displayChords: false, chordFontSize: 999 })
      db.prepare("DELETE FROM screens WHERE name = 'Chords'").run()
      db.prepare('UPDATE screens SET show_chords = 0').run()
      db.prepare(
        "DELETE FROM seeded_defaults WHERE item = 'screen:chords'",
      ).run()
      db.prepare(
        "DELETE FROM app_settings WHERE key = 'move_chords_to_screens_v1'",
      ).run()
    })

    expect(server.log).toContain('Chords on 1 screen(s)')
    const mainAfter = await readScreen(api, main.id)
    expect(mainAfter.showChords).toBe(true)
    expect(mainAfter.monitorNames).toEqual(['HDMI-1'])
    expect(mainAfter.contentConfigs.song).not.toHaveProperty('displayChords')
    expect(mainAfter.contentConfigs.song).not.toHaveProperty('chordFontSize')
    expect(mainAfter.contentConfigs.song.chordScale).toBe(0.7)

    const stageAfter = await readScreen(api, stage.id)
    expect(stageAfter.showChords).toBe(false)
    expect(stageAfter.monitorNames, 'none chosen: automatic').toEqual([])
    expect(stageAfter.contentConfigs.song).not.toHaveProperty('displayChords')
    // Kept between 0.4 and 1 of the lyrics.
    expect(stageAfter.contentConfigs.song.chordScale).toBe(1)

    const chords = await screenNamed(api, 'Chords')
    expect(chords?.showChords, 'an upgrade adds the Chords screen').toBe(true)
  })

  test('a Chords screen the church deleted stays deleted', async () => {
    const chords = (await screenNamed(api, 'Chords'))!
    expect((await api.delete(`/api/screens/${chords.id}`)).ok()).toBeTruthy()
    await restart()
    expect(await screenNamed(api, 'Chords')).toBeUndefined()
  })
})

test.describe('The Show chords switch', () => {
  let screenId: number

  test.beforeEach(async ({ request }) => {
    const response = await request.post('/api/screens', {
      data: { name: `E2E Chords switch ${Date.now()}`, type: 'stage' },
    })
    expect(response.ok()).toBeTruthy()
    screenId = (await response.json()).data.id
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`/api/screens/${screenId}`)
  })

  test('saves from Settings → Screens and from the screen editor', async ({
    page,
    request,
  }) => {
    const showsChords = async () =>
      (await readScreen(request, screenId)).showChords
    expect(await showsChords(), 'a new screen has chords off').toBe(false)

    await page.goto(`/settings/screens?screen=${screenId}`)
    const card = page.locator(
      `[data-testid="screen-card"][data-screen-id="${screenId}"]`,
    )
    const openMoreOptions = () =>
      card.getByText(label('settings', 'sections.screens.groups.more')).click()
    await openMoreOptions()
    const toggle = card.getByTestId('screen-show-chords')
    await expect(toggle).toHaveAttribute('aria-checked', 'false', {
      timeout: 10000,
    })
    await expect(
      card.getByText(
        label('settings', 'sections.screens.showChords.description'),
      ),
    ).toBeVisible()
    await toggle.click()
    await expect.poll(showsChords).toBe(true)

    await page.reload()
    await openMoreOptions()
    await expect(toggle).toHaveAttribute('aria-checked', 'true', {
      timeout: 10000,
    })

    // In the editor: on with its chord size, then off.
    await card
      .getByRole('button', {
        name: label('settings', 'sections.screens.actions.edit'),
      })
      .click()
    const editorToggle = page.getByTestId('screen-editor-show-chords')
    await expect(editorToggle).toHaveAttribute('aria-checked', 'true', {
      timeout: 10000,
    })
    const chordScale = page.getByTestId('screen-editor-chord-scale')
    await expect(chordScale).toHaveValue('60')
    // The preview draws sample chords, so the chord size can be tuned on it.
    const previewChords = page.locator('[data-chord]')
    await expect(previewChords.first()).toBeVisible()
    await editorToggle.click()
    await expect.poll(showsChords).toBe(false)
    await expect(editorToggle).toHaveAttribute('aria-checked', 'false')
    await expect(chordScale).toHaveCount(0)
    await expect(previewChords).toHaveCount(0)
  })
})
