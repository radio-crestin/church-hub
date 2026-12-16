import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A livestream screen hides the song key (gama) by default.
 *
 * The stream audience reads the lyrics; the key is for the musicians in the
 * room. Other screen types keep showing it.
 */

async function createScreen(
  request: APIRequestContext,
  name: string,
  type: string,
) {
  const response = await request.post('/api/screens', { data: { name, type } })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as { id: number }
}

async function readSongConfig(request: APIRequestContext, id: number) {
  const response = await request.get(`/api/screens/${id}`)
  expect(response.ok()).toBeTruthy()
  const screen = (await response.json()).data as {
    contentConfigs: { song: { displayKeyLine?: boolean } }
  }
  return screen.contentConfigs.song
}

const ROOT = '[data-testid="screen-renderer-root"]'
const SONG_KEY = 'Re Minor'

test('a fresh livestream screen hides the gama; primary and stage screens show it', async ({
  page,
  request,
}) => {
  const suffix = Date.now()
  const firstVerse = `Gama verse one ${suffix}`
  const created: number[] = []
  const res = await request.post('/api/songs', {
    data: {
      title: `E2E Gama ${suffix}`,
      keyLine: SONG_KEY,
      slides: [firstVerse, `Gama verse two ${suffix}`].map(
        (content, sortOrder) => ({ content, sortOrder }),
      ),
    },
  })
  expect(res.status()).toBe(201)
  const songId = (await res.json()).data.id
  const present = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(present.ok()).toBeTruthy()

  async function keyOnScreen(screenId: number) {
    await page.goto(`/screen/${screenId}`)
    const root = page.locator(ROOT)
    const shown = page.locator(':not([aria-hidden="true"])')
    await expect(
      root.getByText(firstVerse, { exact: true }).and(shown),
    ).toBeVisible({ timeout: 10000 })
    return root.getByText(SONG_KEY, { exact: true }).and(shown)
  }

  try {
    for (const [type, shown] of [
      ['livestream', false],
      ['primary', true],
      ['stage', true],
    ] as const) {
      await test.step(`a new ${type} screen ${shown ? 'shows' : 'hides'} the gama`, async () => {
        const screen = await createScreen(
          request,
          `E2E Gama ${type} ${suffix}`,
          type,
        )
        created.push(screen.id)
        expect(
          (await readSongConfig(request, screen.id)).displayKeyLine ?? true,
        ).toBe(shown)
        if (type === 'primary') return
        const key = await keyOnScreen(screen.id)
        if (shown) await expect(key).toBeVisible()
        else await expect(key).toHaveCount(0)
      })
    }
  } finally {
    await request.post('/api/presentation/stop')
    for (const id of created) await request.delete(`/api/screens/${id}`)
    await request.delete(`/api/songs/${songId}`)
  }
})
