import { expect, test } from '@playwright/test'

/**
 * Slide HTML is turned into plain text in many places (the projection, its
 * "next" strip, the slide list, search). Songs already in a church's library
 * store some characters as HTML codes (`&#039;`, `&quot;`, `&lt;`, real rows
 * from a production database, 2026-10-04): they show as the characters. Tags
 * are removed until none is left and entities decoded in one pass (#89), so
 * text a user typed as `&lt;b&gt;` stays that text instead of turning into
 * `<b>`. The server's health reply never carries a stack trace.
 */

const STORED_CODES = [
  '<p>A fost chemat în Cana Galileea</p><p>Acolo apa&#039;n vin se prefăcuse</p>',
  '<p>&lt;number&gt; Isus, Isus al nostru soare</p><p>În locu&#039;n care ești &quot;chemat&quot;.</p>',
  '<p>Tom &amp; Jerry &lt;3</p><p>Type &amp;lt;b&amp;gt; for bold</p>',
]
const SHOWN = [
  "Acolo apa'n vin se prefăcuse",
  '<number> Isus, Isus al nostru soare',
  'În locu\'n care ești "chemat".',
  'Tom & Jerry <3',
  'Type &lt;b&gt; for bold',
]

test('stored HTML codes show as characters, and escaped text stays as typed', async ({
  page,
  request,
}) => {
  const created = await request.post('/api/songs', {
    data: {
      title: `E2E Entities qzent${Date.now()}`,
      slides: STORED_CODES.map((content, sortOrder) => ({
        content,
        sortOrder,
      })),
    },
  })
  expect(created.status()).toBe(201)
  const songId = (await created.json()).data.id as number
  const screen = await request.post('/api/screens', {
    data: { name: `E2E Entities stage ${Date.now()}`, type: 'stage' },
  })
  const screenId = (await screen.json()).data.id as number
  const { data: read } = await (
    await request.get(`/api/screens/${screenId}`)
  ).json()
  await request.put(`/api/screens/${screenId}/next-slide-config`, {
    data: { config: { ...read.nextSlideConfig, enabled: true } },
  })

  try {
    await test.step('on the projection and its next-slide strip', async () => {
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await page.goto(`/screen/${screenId}`)
      const body = page.locator('body')
      // The live slide, and the next one in the strip.
      for (const text of SHOWN.slice(0, 3)) {
        await expect(body).toContainText(text)
      }
      // On the second slide, the third is the next one.
      await request.post('/api/presentation/navigate-temporary', {
        data: { direction: 'next', requestTimestamp: Date.now() },
      })
      for (const text of SHOWN.slice(3)) await expect(body).toContainText(text)
      await expect(body).not.toContainText('Type <b> for bold')
      for (const code of ['&#039;', '&quot;', '&amp;']) {
        await expect(body).not.toContainText(code)
      }
    })

    await test.step('in the song page slide list', async () => {
      await page.goto(`/songs/${songId}`)
      for (const text of SHOWN) {
        await expect(page.getByText(text).first()).toBeVisible()
      }
      await expect(page.getByText('&#039;')).toHaveCount(0)
    })

    await test.step('in search, typed with a plain apostrophe', async () => {
      await expect
        .poll(async () => {
          const response = await request.get(
            `/api/songs/search?q=${encodeURIComponent("apa'n vin se prefăcuse")}`,
          )
          const { data } = await response.json()
          return (data as Array<{ id: number }>).some((s) => s.id === songId)
        })
        .toBe(true)
    })

    await test.step('health reports the boot state without a stack', async () => {
      const response = await request.get('/api/health')
      const text = await response.text()
      expect(JSON.parse(text).ready).toBe(true)
      expect(text).not.toContain('stack')
    })
  } finally {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${songId}`)
    await request.delete(`/api/screens/${screenId}`)
  }
})
