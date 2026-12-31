import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Song versions: two songs linked form a group, the same from either member,
 * with a primary that can change; unlinking one collapses a group of one.
 * Suggestions find similar songs by title (diacritics and punctuation aside)
 * or by their verses alone, never filler-word collisions nor songs already
 * linked. The song page's Versiuni panel puts the opened song first, then
 * the suggestions by score, and stays collapsed once the operator closes it.
 */

const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const createdSongIds: number[] = []

async function createSong(
  request: APIRequestContext,
  title: string,
  verses: string[] = [`${title} stanza 1`],
): Promise<number> {
  const res = await request.post('/api/songs', {
    data: {
      title,
      slides: verses.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(res.status()).toBe(201)
  const id = (await res.json()).data.id as number
  createdSongIds.push(id)
  return id
}

async function similarTo(request: APIRequestContext, songId: number) {
  const res = await request.get(`/api/songs/${songId}/similar?limit=10`)
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data as Array<{
    songId: number
    reason: string
    score: number
  }>
}

const link = async (request: APIRequestContext, a: number, b: number) => {
  const res = await request.post('/api/song-groups/link', {
    data: { songIdA: a, songIdB: b },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data as {
    id: number
    primarySongId: number
    memberSongIds: number[]
  }
}

test.afterAll(async ({ request }) => {
  for (const id of createdSongIds) await request.delete(`/api/songs/${id}`)
})

test('linked versions share one group; suggestions find the real versions only', async ({
  request,
}) => {
  await test.step('a group: the same from either member, its primary, unlinked', async () => {
    const a = await createSong(request, `E2E Versions A ${tag}`)
    const b = await createSong(request, `E2E Versions B ${tag}`)
    const group = await link(request, a, b)
    expect(group.memberSongIds).toEqual(expect.arrayContaining([a, b]))
    // The first one linked is the primary.
    expect(group.primarySongId).toBe(a)
    for (const id of [a, b]) {
      const { data } = await (
        await request.get(`/api/songs/${id}/group`)
      ).json()
      expect(data.id).toBe(group.id)
    }

    const updated = await request.post(`/api/song-groups/${group.id}/primary`, {
      data: { songId: b },
    })
    expect((await updated.json()).data.primarySongId).toBe(b)

    // Detaching one leaves a group of one, which is dissolved.
    expect((await request.delete(`/api/songs/${b}/group`)).ok()).toBeTruthy()
    for (const id of [a, b]) {
      const { data } = await (
        await request.get(`/api/songs/${id}/group`)
      ).json()
      expect(data).toBeNull()
    }
  })

  await test.step('a title that differs only by diacritics and commas', async () => {
    const original = await createSong(
      request,
      `Doamne Te slavesc fara diacritice ${tag}`,
    )
    const alt = await createSong(
      request,
      `Doamne, Te slăvesc fără diacritice ${tag}`,
    )
    expect((await similarTo(request, original)).map((s) => s.songId)).toContain(
      alt,
    )
  })

  await test.step('filler-word titles do not pull in unrelated songs', async () => {
    const subject = await createSong(
      request,
      `Doamne mai vreau Rusalii cu limbi de foc ${tag}`,
    )
    const duplicate = await createSong(
      request,
      `Doamne mai vreau Rusalii cu limbi de foc ${tag} v2`,
    )
    const fillers = [
      await createSong(request, `Doamne nu mai vreau nimic ${tag}`),
      await createSong(request, `Doamne vreau si-Ti cer sa fiu ${tag}`),
      await createSong(request, `Vreau sa ies Doamne astazi din lume ${tag}`),
      await createSong(request, `Chiar mii de limbi de as vrea ${tag}`),
    ]
    const ids = (await similarTo(request, subject)).map((s) => s.songId)
    expect(ids).toContain(duplicate)
    for (const id of fillers) expect(ids).not.toContain(id)
  })

  await test.step('a re-titled version is found by its verses alone', async () => {
    // No word in common between the titles, nor with the verses (the tag
    // stays out of them): only the verse-overlap recall can find it.
    const verses = [
      'Izvorul tainic susura pe coama muntelui de clestar',
      'Privighetoarea ingana un cantec uitat peste valea adanca',
    ]
    const subject = await createSong(
      request,
      `Dimineata aurie de toamna tarzie ${tag}`,
      verses,
    )
    const reTitled = await createSong(
      request,
      'Cantarea linistii necuprinse de seara',
      verses,
    )
    const hit = (await similarTo(request, subject)).find(
      (s) => s.songId === reTitled,
    )
    expect(hit).toMatchObject({ reason: 'lyrics' })
    expect(hit?.score).toBeGreaterThanOrEqual(0.7)
  })

  await test.step('never the song itself nor a version already linked', async () => {
    const a = await createSong(request, `Iisus Hristos a inviat ${tag}`)
    const b = await createSong(request, `Iisus Hristos a înviat ${tag}`)
    const c = await createSong(request, `Iisus Hristos a inviat azi ${tag}`)
    await link(request, a, b)
    const ids = (await similarTo(request, a)).map((s) => s.songId)
    expect(ids).not.toContain(b)
    expect(ids).not.toContain(a)
    expect(ids).toContain(c)
  })
})

test('the Versiuni panel leads with the opened song, then suggestions by score', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  const current = page.getByTestId('version-current-row')

  await test.step('in a group, the opened song is pinned above its versions', async () => {
    // "ZZZ…" sorts after "AAA…": plain title order would put the other first.
    const a = await createSong(request, `ZZZ E2E Pinned Top ${tag}`)
    const b = await createSong(request, `AAA E2E Pinned Top ${tag}`)
    await link(request, a, b)
    await page.goto(`/songs/${a}`)
    await expect(current).toContainText(`ZZZ E2E Pinned Top ${tag}`)
    await expect(current).toContainText(/current|deschisă/i)
    const rows = page.locator(
      '[data-testid="version-current-row"], [data-testid="version-member-row"]',
    )
    await expect(rows.first()).toHaveAttribute(
      'data-testid',
      'version-current-row',
    )
    await expect(page.getByTestId('version-member-row').first()).toContainText(
      `AAA E2E Pinned Top ${tag}`,
    )
  })

  const sharedVerse = `Strofa unica de test pentru sortare ${tag}`
  const subject = await createSong(request, `Sortare scor mare ${tag}`, [
    sharedVerse,
  ])
  // The same title and verse: the top score.
  const high = await createSong(request, `Sortare scor mare ${tag} v2`, [
    sharedVerse,
  ])
  // Half the verses in common: clearly lower.
  await createSong(request, `Sortare scor mare ${tag} extra`, [
    `Strofa unica de test ${tag}`,
    'Complet alte cuvinte adaugate aici acum',
  ])

  await test.step('a song on its own: its row, then the suggestions, best first', async () => {
    await page.goto(`/songs/${subject}`)
    await expect(current).toContainText(`Sortare scor mare ${tag}`)
    const suggestions = page.getByTestId('version-suggestion-row')
    await expect(suggestions).toHaveCount(2)
    await expect(suggestions.nth(0)).toContainText(
      `Sortare scor mare ${tag} v2`,
    )
    await expect(suggestions.nth(1)).toContainText(
      `Sortare scor mare ${tag} extra`,
    )
    const percents = (await suggestions.allInnerTexts()).map((text) =>
      Number(/(\d+)\s*%/.exec(text)?.[1] ?? -1),
    )
    expect(percents[0]).toBeGreaterThanOrEqual(percents[1])
    expect(percents[1]).toBeGreaterThanOrEqual(0)
  })

  await test.step('hidden, it stays hidden on the next song with suggestions, counted in the bar', async () => {
    const toggle = page.getByTestId('workspace-section-versions')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await page.goto(`/songs/${high}`)
    await expect(page.getByTestId('versions-bar-count')).toHaveText(/^\d+$/)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })
})
