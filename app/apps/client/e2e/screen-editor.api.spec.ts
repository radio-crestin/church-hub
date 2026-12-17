import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The screens API: a new screen's defaults, the settings each screen keeps of
 * its own, a duplicate that carries them all, and deletion.
 */

interface Screen {
  id: number
  name: string
  type: string
  width: number
  height: number
  isActive: boolean
  isPreviewScreen: boolean
  alwaysOnTop: boolean
  openOnStartup: boolean
  templateId: number
  contentConfigs: Record<string, any>
  globalSettings: Record<string, any>
  nextSlideConfig?: { enabled?: boolean; labelText?: string }
  sceneTemplates: Record<string, number>
}

async function createScreen(
  request: APIRequestContext,
  data: Record<string, unknown>,
): Promise<Screen> {
  const response = await request.post('/api/screens', { data })
  expect(response.status()).toBe(201)
  return (await response.json()).data
}

async function readScreen(
  request: APIRequestContext,
  id: number,
): Promise<Screen> {
  const response = await request.get(`/api/screens/${id}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data
}

/** The song config with the lyrics in this font and these extra styles. */
function songInFont(
  screen: Screen,
  fontFamily: string,
  style: Record<string, unknown> = {},
) {
  const song = screen.contentConfigs.song
  return {
    ...song,
    mainText: {
      ...song.mainText,
      style: { ...song.mainText.style, fontFamily, ...style },
    },
  }
}

test.describe('Screens API', () => {
  const screenIds: number[] = []
  const templateIds: number[] = []

  test.afterAll(async ({ request }) => {
    for (const id of screenIds) {
      await request.delete(`/api/screens/${id}`).catch(() => {})
    }
    for (const id of templateIds) {
      await request.delete(`/api/slide-templates/${id}`).catch(() => {})
    }
  })

  test('a new screen has its defaults, keeps its own settings, duplicates whole and deletes', async ({
    request,
  }) => {
    await test.step("a new screen stays on top, opens at start and has no next-slide strip, whatever its type; each is the user's to change", async () => {
      for (const type of ['stage', 'primary', 'livestream', 'kiosk']) {
        const created = await createScreen(request, {
          name: `E2E Defaults ${type} ${Date.now()}`,
          type,
        })
        screenIds.push(created.id)
        const screen = await readScreen(request, created.id)
        // T-026: a page opened on the projector's display can't cover it.
        expect(screen.alwaysOnTop, type).toBe(true)
        expect(screen.openOnStartup, type).toBe(true)
        // The "Urmează:" strip appeared over set-up screens after an upgrade.
        expect(screen.nextSlideConfig?.enabled, type).toBe(false)
        expect(screen.nextSlideConfig?.labelText, type).toBeTruthy()
      }
      const { data: defaults } = await (
        await request.get('/api/screens')
      ).json()
      for (const screen of defaults as Screen[]) {
        expect(typeof screen.openOnStartup).toBe('boolean')
        if (['Main', 'Stage'].includes(screen.name)) {
          expect(screen.alwaysOnTop, screen.name).toBe(true)
        }
      }

      const notOnTop = await createScreen(request, {
        name: `E2E Not On Top ${Date.now()}`,
        type: 'stage',
        alwaysOnTop: false,
        isActive: true,
      })
      screenIds.push(notOnTop.id)
      expect(notOnTop.alwaysOnTop).toBe(false)

      // Not opening at start leaves the screen active: it still opens when
      // something is presented to it.
      const off = await request.post('/api/screens', {
        data: {
          id: notOnTop.id,
          name: notOnTop.name,
          type: notOnTop.type,
          openOnStartup: false,
        },
      })
      expect(off.status()).toBe(200)
      expect((await off.json()).data).toMatchObject({
        openOnStartup: false,
        isActive: true,
      })

      const nextSlide = await request.put(
        `/api/screens/${notOnTop.id}/next-slide-config`,
        {
          data: {
            config: { ...notOnTop.nextSlideConfig, enabled: true },
          },
        },
      )
      expect(nextSlide.ok()).toBeTruthy()
      expect(
        (await readScreen(request, notOnTop.id)).nextSlideConfig?.enabled,
      ).toBe(true)
    })

    await test.step('each screen keeps its own settings, a duplicate carries them all, and a deleted or unknown screen is not found', async () => {
      const name = `E2E Screens ${Date.now()}`
      const alpha = await createScreen(request, {
        name: `${name} alpha`,
        type: 'stage',
        width: 1280,
        height: 720,
      })
      const beta = await createScreen(request, {
        name: `${name} beta`,
        type: 'primary',
      })
      screenIds.push(alpha.id, beta.id)
      const listed = (await (await request.get('/api/screens')).json())
        .data as Screen[]
      expect(listed.map((s) => s.id)).toEqual(
        expect.arrayContaining([alpha.id, beta.id]),
      )

      // Each screen's own lyrics font, background and clock.
      const full = await readScreen(request, alpha.id)
      templateIds.push(full.templateId)
      for (const [screen, font, style] of [
        [full, 'Georgia', { maxFontSize: 123, alignment: 'left' }],
        [await readScreen(request, beta.id), 'Arial', {}],
      ] as const) {
        const saved = await request.put(
          `/api/screens/${screen.id}/config/song`,
          {
            data: { config: songInFont(screen, font, style) },
          },
        )
        expect(saved.ok()).toBeTruthy()
      }
      const settings = await request.put(
        `/api/screens/${alpha.id}/global-settings`,
        {
          data: {
            settings: {
              ...full.globalSettings,
              defaultBackground: { type: 'color', color: '#123456' },
              clockConfig: {
                ...full.globalSettings.clockConfig,
                format: '24h',
                showSeconds: true,
              },
            },
          },
        },
      )
      expect(settings.ok()).toBeTruthy()
      const nextSlide = await request.put(
        `/api/screens/${alpha.id}/next-slide-config`,
        {
          data: {
            config: {
              ...full.nextSlideConfig,
              enabled: true,
              labelText: 'Next:',
            },
          },
        },
      )
      expect(nextSlide.ok()).toBeTruthy()
      const sceneTemplate = await request.post('/api/slide-templates', {
        data: { name: `${name} scene`, fromId: full.templateId },
      })
      expect(sceneTemplate.status()).toBe(201)
      const sceneTemplateId = (await sceneTemplate.json()).data.id as number
      templateIds.push(sceneTemplateId)
      const scene = await request.put(
        `/api/screens/${alpha.id}/scene-templates/E2E%20Scene`,
        { data: { templateId: sceneTemplateId } },
      )
      expect(scene.status()).toBe(200)

      const source = await readScreen(request, alpha.id)
      expect(source.contentConfigs.song.mainText.style).toMatchObject({
        fontFamily: 'Georgia',
        maxFontSize: 123,
      })
      expect(source.globalSettings.clockConfig).toMatchObject({
        format: '24h',
        showSeconds: true,
      })
      expect(source.nextSlideConfig).toMatchObject({
        enabled: true,
        labelText: 'Next:',
      })
      expect(
        (await readScreen(request, beta.id)).contentConfigs.song.mainText.style
          .fontFamily,
      ).toBe('Arial')

      // The duplicate: every setting, its own template, never active nor the
      // preview screen.
      const duplicated = await request.post(
        `/api/screens/${alpha.id}/duplicate`,
      )
      expect(duplicated.status()).toBe(201)
      const copy = (await duplicated.json()).data as Screen
      screenIds.push(copy.id)
      expect(copy).toMatchObject({
        name: `${name} alpha (copy)`,
        type: 'stage',
        width: 1280,
        height: 720,
        isActive: false,
        isPreviewScreen: false,
      })
      const copied = await readScreen(request, copy.id)
      templateIds.push(copied.templateId)
      expect(copied.templateId).not.toBe(source.templateId)
      expect(copied.contentConfigs.song).toEqual(source.contentConfigs.song)
      expect(copied.globalSettings.defaultBackground.color).toBe('#123456')
      expect(copied.nextSlideConfig).toEqual(source.nextSlideConfig)
      expect(copied.sceneTemplates).toEqual({ 'E2E Scene': sceneTemplateId })

      // Deleted, it is gone; an unknown one is not found.
      expect((await request.delete(`/api/screens/${beta.id}`)).ok()).toBe(true)
      expect((await request.get(`/api/screens/${beta.id}`)).status()).toBe(404)
      expect((await request.get('/api/screens/99999999')).status()).toBe(404)
      expect(
        (await request.post('/api/screens/99999999/duplicate')).status(),
      ).toBe(404)
    })
  })
})
