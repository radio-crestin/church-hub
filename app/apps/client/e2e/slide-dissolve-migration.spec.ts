import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * The factory slide change became a smooth dissolve (the old text eases out,
 * the new one starts slowly and settles). On upgrade, a screen still on the
 * old factory crossfade gets the dissolve of its screen type; a transition
 * someone chose stays. This takes a fresh install back to the old crossfade
 * (Main, Live Stream) with a chosen transition on the Kiosk, then starts the
 * new version on it.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const OLD_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const fade = (duration: number, easing: string) => ({
  type: 'fade',
  duration,
  delay: 0,
  easing,
})
const OLD_CROSSFADE = {
  primary: { in: fade(400, OLD_EASE), out: fade(350, OLD_EASE) },
  livestream: { in: fade(350, OLD_EASE), out: fade(300, OLD_EASE) },
}
const CHOSEN = fade(800, 'ease-in-out')
const DISSOLVE = {
  primary: {
    slideTransitionIn: fade(600, 'cubic-bezier(0.65, 0, 0.35, 1)'),
    slideTransitionOut: fade(300, 'cubic-bezier(0.45, 0, 0.55, 1)'),
  },
  livestream: {
    slideTransitionIn: fade(500, 'cubic-bezier(0.65, 0, 0.35, 1)'),
    slideTransitionOut: fade(250, 'cubic-bezier(0.45, 0, 0.55, 1)'),
  },
}

type Element = Record<string, unknown> & { animationIn?: unknown }
type Layouts = Record<string, Record<string, Element | undefined>>

let server: ExtraServer
let api: APIRequestContext
const screenIds: Record<string, number> = {}

/** Every text element's slide transitions set to `slideIn` / `slideOut`. */
function setSlideTransitions(
  layouts: Layouts,
  slideIn: unknown,
  slideOut: unknown,
) {
  for (const layout of Object.values(layouts)) {
    for (const element of Object.values(layout ?? {})) {
      if (!element?.animationIn) continue
      element.slideTransitionIn = slideIn
      element.slideTransitionOut = slideOut
    }
  }
}

/** Main and Live Stream on the old crossfade; the Kiosk on a chosen fade. */
function toOldFactory(databasePath: string) {
  const db = new DatabaseSync(databasePath)
  try {
    const screens = db
      .prepare('SELECT id, name, template_id FROM screens')
      .all() as { id: number; name: string; template_id: number }[]
    for (const screen of screens) {
      screenIds[screen.name] = screen.id
      const old =
        screen.name === 'Main'
          ? OLD_CROSSFADE.primary
          : screen.name === 'Live Stream'
            ? OLD_CROSSFADE.livestream
            : screen.name === 'Kiosk'
              ? { in: CHOSEN, out: CHOSEN }
              : null
      if (!old) continue
      const row = db
        .prepare('SELECT layouts FROM slide_templates WHERE id = ?')
        .get(screen.template_id) as { layouts: string }
      const layouts = JSON.parse(row.layouts) as Layouts
      setSlideTransitions(layouts, old.in, old.out)
      db.prepare('UPDATE slide_templates SET layouts = ? WHERE id = ?').run(
        JSON.stringify(layouts),
        screen.template_id,
      )
    }
    db.prepare(
      "DELETE FROM app_settings WHERE key = 'smooth_factory_slide_dissolve_v1'",
    ).run()
  } finally {
    db.close()
  }
}

/** The slide transitions of every text element on the screen, deduplicated. */
async function slideTransitions(name: string) {
  const response = await api.get(`/api/screens/${screenIds[name]}`)
  expect(response.ok()).toBeTruthy()
  const layouts = (await response.json()).data.contentConfigs as Layouts
  const seen = new Set<string>()
  for (const layout of Object.values(layouts)) {
    for (const element of Object.values(layout ?? {})) {
      if (!element?.animationIn) continue
      seen.add(
        JSON.stringify({
          slideTransitionIn: element.slideTransitionIn,
          slideTransitionOut: element.slideTransitionOut,
        }),
      )
    }
  }
  return [...seen].map((json) => JSON.parse(json))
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

test('a screen on the old factory crossfade gets its screen type’s dissolve; a chosen transition and the stage’s cuts stay', async () => {
  expect(server.log).toContain('The slide dissolve on 2 template(s)')
  expect(await slideTransitions('Main')).toEqual([DISSOLVE.primary])
  expect(await slideTransitions('Live Stream')).toEqual([DISSOLVE.livestream])
  // A chosen transition and the stage's cuts stay.
  expect(await slideTransitions('Kiosk')).toEqual([
    { slideTransitionIn: CHOSEN, slideTransitionOut: CHOSEN },
  ])
  const stage = await slideTransitions('Stage')
  expect(stage.length).toBeGreaterThan(0)
  for (const transitions of stage) {
    expect(transitions.slideTransitionIn.type).toBe('none')
  }
})
