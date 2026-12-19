import { expect, test } from '@playwright/test'

/**
 * Hiding a song category takes its songs out of the song list, search and
 * the version suggestions, however many it holds (a large one must not crowd
 * visible songs out of search); the category stays for admins, flagged, and
 * showing it again brings everything back. Nothing is deleted.
 */

test('hiding a category hides its songs from the list, search and suggestions until shown again', async ({
  request,
}) => {
  const stamp = `${Date.now()}`
  const catName = `E2E Hide Cat ${stamp}`
  const word = `zorbex${stamp}`
  const lyrics = [
    { content: `Slava Domnului in veci match ${stamp}`, sortOrder: 0 },
    { content: `Cantam impreuna o cantare noua ${stamp}`, sortOrder: 1 },
  ]
  const category = (
    await (
      await request.post('/api/categories', {
        data: { name: catName, priority: 1 },
      })
    ).json()
  ).data as { id: number; isHidden: number }
  expect(category.isHidden).toBe(0)
  const songIds: number[] = []
  const batch = async (songs: object[], categoryId?: number) => {
    const response = await request.post('/api/songs/batch', {
      data: { categoryId, overwriteDuplicates: false, songs },
    })
    expect(response.status()).toBe(201)
    const ids = (await response.json()).data.songIds as number[]
    songIds.push(...ids)
    return ids
  }

  try {
    // In the category: one song with the same lyrics as a visible one (a
    // strong version match), and more matches of the word than search's
    // 400 candidates, each with it in its title so they outrank the visible
    // songs (the word in their lyrics).
    const [candidate] = await batch(
      [
        { title: `E2E Match Beta ${stamp}`, slides: lyrics },
        ...Array.from({ length: 450 }, (_, i) => ({
          title: `${word} hidden ${i}`,
          slides: [{ content: `${word} hidden lyrics ${i}`, sortOrder: 0 }],
        })),
      ],
      category.id,
    )
    const [subject, ...visible] = await batch([
      { title: `E2E Match Alpha ${stamp}`, slides: lyrics },
      ...[1, 2].map((i) => ({
        title: `E2E Crowd Visible ${i} ${stamp}`,
        slides: [{ content: `a visible verse with ${word}`, sortOrder: 0 }],
      })),
    ])

    const inList = async () => {
      const { data } = await (
        await request.get(`/api/songs?categoryIds=${category.id}&limit=1`)
      ).json()
      return data.total > 0
    }
    const found = async (query: string) =>
      (
        (
          await (
            await request.get(
              `/api/songs/search?q=${encodeURIComponent(query)}`,
            )
          ).json()
        ).data as Array<{ id: number }>
      ).map((song) => song.id)
    const suggested = async () =>
      (
        (
          await (
            await request.get(`/api/songs/${subject}/similar?limit=20`)
          ).json()
        ).data as Array<{ songId: number }>
      ).map((song) => song.songId)
    const setHidden = async (isHidden: number) => {
      const response = await request.post('/api/categories', {
        data: { id: category.id, name: catName, isHidden },
      })
      expect((await response.json()).data.isHidden).toBe(isHidden)
    }

    expect(await inList()).toBe(true)
    expect(await found(`E2E Match Beta ${stamp}`)).toContain(candidate)
    expect(await suggested()).toContain(candidate)

    await setHidden(1)
    expect(await inList()).toBe(false)
    expect(await found(`E2E Match Beta ${stamp}`)).not.toContain(candidate)
    expect(await suggested()).not.toContain(candidate)
    expect((await found(word)).sort()).toEqual([...visible].sort())
    // The category itself stays for admins, flagged hidden.
    const categories = (await (await request.get('/api/categories')).json())
      .data as Array<{ id: number; isHidden: number }>
    expect(categories.find((c) => c.id === category.id)?.isHidden).toBe(1)

    await setHidden(0)
    expect(await inList()).toBe(true)
    expect(await found(`E2E Match Beta ${stamp}`)).toContain(candidate)
    expect(await suggested()).toContain(candidate)
  } finally {
    await request.delete('/api/songs/bulk', { data: { ids: songIds } })
    await request.delete(`/api/categories/${category.id}`)
  }
})
