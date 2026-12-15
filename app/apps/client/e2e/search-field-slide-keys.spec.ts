import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The keys an operator presents with. Default sidebar keys run F4 upward in
 * the sidebar's order, so F5 opens Songs with its search focused; on an open
 * song F5 keeps its presenter-remote meaning and presents it. T-140: with the
 * focus in a search field, Down/Up/PageDown/PageUp still move the live slide,
 * while the field keeps Left/Right for the caret and Space for a space.
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'

async function sidebarKeys(request: APIRequestContext) {
  const { data } = await (await request.get(SIDEBAR_SETTING)).json()
  const config = JSON.parse(data.value) as {
    items: Array<{ builtinId?: string; settings?: { shortcuts?: string[] } }>
  }
  return Object.fromEntries(
    config.items
      .filter((item) => item.builtinId)
      .map((item) => [item.builtinId, item.settings?.shortcuts?.[0]]),
  )
}

test('F5 opens Songs and presents a song; slide keys work from a search field', async ({
  page,
  request,
}) => {
  await request.post('/api/presentation/clear-temporary')
  const res = await request.post('/api/songs', {
    data: {
      title: `E2E Search Keys ${Date.now()}`,
      slides: [1, 2, 3, 4, 5].map((n) => ({
        content: `Search keys slide ${n}`,
        sortOrder: n - 1,
      })),
    },
  })
  expect(res.status()).toBe(201)
  const songId = (await res.json()).data.id as number
  const slideIndex = async () => {
    const { data } = await (await request.get('/api/presentation/state')).json()
    const live = data?.temporaryContent
    return live?.type === 'song' && live.data.songId === songId
      ? (live.data.currentSlideIndex as number)
      : -1
  }
  const blur = () =>
    page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  try {
    await test.step('default page keys run F4 upward in sidebar order', async () => {
      expect(await sidebarKeys(request)).toMatchObject({
        present: 'F4',
        songs: 'F5',
        bible: 'F6',
        schedules: 'F7',
      })
    })

    await test.step('F5 opens Songs with the search focused', async () => {
      await page.goto('/bible')
      await page.waitForLoadState('networkidle')
      await blur()
      await page.keyboard.press('F5')
      await expect(page).toHaveURL(/\/songs\/?(\?.*)?$/)
      await expect(page.getByPlaceholder(/search|caut/i).first()).toBeFocused()
    })

    await test.step('F5 on an open song presents it and stays on the song', async () => {
      await page.goto(`/songs/${songId}`)
      await page.waitForLoadState('networkidle')
      await blur()
      await page.keyboard.press('F5')
      await expect.poll(slideIndex).toBe(0)
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
    })

    await test.step('in the Bible search, Down/PageDown/Up move the live song', async () => {
      await page.goto('/bible')
      const search = page.getByPlaceholder(/search|caut/i).first()
      await expect(search).toBeFocused()
      // "Ioan" opens the book's chapters: no verse list to walk.
      await search.pressSequentially('Ioan')
      await expect(
        page.getByRole('button', { name: '21', exact: true }),
      ).toBeVisible()
      await search.press('ArrowDown')
      await expect.poll(slideIndex).toBe(1)
      await search.press('PageDown')
      await expect.poll(slideIndex).toBe(2)
      await search.press('ArrowUp')
      await expect.poll(slideIndex).toBe(1)

      // Right moves the caret only: the next Down lands one slide on.
      await search.press('ArrowRight')
      await search.press('ArrowDown')
      await expect.poll(slideIndex).toBe(2)
      // Space types a space only: the next Up lands one slide back.
      await search.press('Space')
      await expect(search).toHaveValue('Ioan ')
      await search.press('ArrowUp')
      await expect.poll(slideIndex).toBe(1)
      await expect(search).toBeFocused()
    })
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${songId}`)
  }
})
