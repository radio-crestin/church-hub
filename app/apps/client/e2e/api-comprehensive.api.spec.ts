import { expect, test } from '@playwright/test'

/**
 * Comprehensive API endpoint tests covering all documented endpoints.
 * These tests verify status codes, response shapes, and basic CRUD operations.
 */

test.describe('Health & Connectivity', () => {
  test('ping, docs, screens, presentation, settings, categories and music answer; settings and categories walk their CRUD', async ({
    request,
  }) => {
    await test.step('ping endpoint returns pong', async () => {
      const response = await request.get('/api/ping')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
      expect(json.data).toBe('pong')
    })
    await test.step('API docs page is accessible', async () => {
      const response = await request.get('/api/docs')
      expect(response.status()).toBe(200)
    })
    await test.step('GET /api/screens returns list', async () => {
      const response = await request.get('/api/screens')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('GET /api/screens/:id returns screen with configs', async () => {
      const listResponse = await request.get('/api/screens')
      const listJson = await listResponse.json()

      if (listJson.data.length === 0) {
        test.skip(true, 'No screens available')
        return
      }

      const id = listJson.data[0].id
      const response = await request.get(`/api/screens/${id}`)
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data).toHaveProperty('id')
    })
    await test.step('GET /api/presentation/state returns state', async () => {
      const response = await request.get('/api/presentation/state')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
    })
    await test.step('POST /api/presentation/stop returns state', async () => {
      const response = await request.post('/api/presentation/stop')
      expect(response.status()).toBe(200)
    })
    await test.step('POST /api/presentation/clear returns state', async () => {
      const response = await request.post('/api/presentation/clear')
      expect(response.status()).toBe(200)
    })
    await test.step('POST /api/presentation/show returns state', async () => {
      const response = await request.post('/api/presentation/show')
      expect(response.status()).toBe(200)
    })
    await test.step('GET /api/settings/app_settings returns settings', async () => {
      const response = await request.get('/api/settings/app_settings')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('GET /api/settings/user_preferences returns settings', async () => {
      const response = await request.get('/api/settings/user_preferences')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('GET /api/settings/cache_metadata returns settings', async () => {
      const response = await request.get('/api/settings/cache_metadata')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('POST + GET + DELETE setting lifecycle', async () => {
      const key = `api_test_${Date.now()}`

      // Create
      const createResponse = await request.post('/api/settings/app_settings', {
        data: { key, value: 'test_value' },
      })
      expect(createResponse.status()).toBe(200)

      // Read
      const getResponse = await request.get(`/api/settings/app_settings/${key}`)
      expect(getResponse.status()).toBe(200)
      const getData = await getResponse.json()
      expect(getData.data.value).toBe('test_value')

      // Delete
      const deleteResponse = await request.delete(
        `/api/settings/app_settings/${key}`,
      )
      expect(deleteResponse.status()).toBe(200)

      // Verify gone
      const verifyResponse = await request.get(
        `/api/settings/app_settings/${key}`,
      )
      const verifyData = await verifyResponse.json()
      expect(verifyData.data).toBeNull()
    })
    await test.step('GET /api/categories returns list', async () => {
      const response = await request.get('/api/categories')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('POST + DELETE category lifecycle', async () => {
      const createResponse = await request.post('/api/categories', {
        data: {
          name: `E2E Cat ${Date.now()} ${Math.random().toString(36).slice(2)}`,
        },
      })
      expect([200, 201, 409]).toContain(createResponse.status())
      if (![200, 201].includes(createResponse.status())) {
        test.skip(true, 'Could not create category')
        return
      }

      const { data: created } = await createResponse.json()
      expect(created).toHaveProperty('id')

      const deleteResponse = await request.delete(
        `/api/categories/${created.id}`,
      )
      expect(deleteResponse.status()).toBe(200)
    })
    await test.step('GET /api/music/player/status returns status', async () => {
      const response = await request.get('/api/music/player/status')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data).toHaveProperty('installed')
      expect(json.data).toHaveProperty('available')
    })
    await test.step('GET /api/music/folders returns folders', async () => {
      const response = await request.get('/api/music/folders')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('GET /api/music/files returns files', async () => {
      const response = await request.get('/api/music/files')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('GET /api/music/playlists returns playlists', async () => {
      const response = await request.get('/api/music/playlists')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(Array.isArray(json.data)).toBe(true)
    })
  })
})

test.describe('Bible API', () => {
  let testBookId: number
  let testVerseId: number

  test.beforeAll(async ({ request }) => {
    const translationsResponse = await request.get('/api/bible/translations')
    const translationsJson = await translationsResponse.json()

    if (translationsJson.data.length === 0) return

    const booksResponse = await request.get(
      `/api/bible/books/${translationsJson.data[0].id}`,
    )
    const booksJson = await booksResponse.json()

    if (booksJson.data.length === 0) return
    testBookId = booksJson.data[0].id

    const versesResponse = await request.get(
      `/api/bible/verses/${testBookId}/1`,
    )
    const versesJson = await versesResponse.json()

    if (versesJson.data.length > 0) {
      testVerseId = versesJson.data[0].id
    }
  })

  test('the Bible answers: translations, books, chapters, verses, the next verse and the search', async ({
    request,
  }) => {
    await test.step('verses, the next verse and the search answer', async () => {
      await test.step('GET /api/bible/verses/:bookId/:chapter returns verses', async () => {
        if (!testBookId) {
          test.skip(true, 'No test book available')
          return
        }

        const response = await request.get(`/api/bible/verses/${testBookId}/1`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(Array.isArray(json.data)).toBe(true)
        expect(json.data.length).toBeGreaterThan(0)

        // Each verse should have id, text, verseNumber
        expect(json.data[0]).toHaveProperty('id')
        expect(json.data[0]).toHaveProperty('text')
      })
      await test.step('GET /api/bible/verse/:id returns single verse', async () => {
        if (!testVerseId) {
          test.skip(true, 'No test verse available')
          return
        }

        const response = await request.get(`/api/bible/verse/${testVerseId}`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data).toHaveProperty('id')
        expect(json.data.id).toBe(testVerseId)
      })
      await test.step('GET /api/bible/next-verse/:verseId returns next verse', async () => {
        if (!testVerseId) {
          test.skip(true, 'No test verse available')
          return
        }

        const response = await request.get(
          `/api/bible/next-verse/${testVerseId}`,
        )
        expect(response.status()).toBe(200)

        const json = await response.json()
        // Can be a verse object or null (if last verse in Bible)
        if (json.data !== null) {
          expect(json.data).toHaveProperty('id')
        }
      })
      await test.step('GET /api/bible/search works for text search', async () => {
        const response = await request.get(
          `/api/bible/search?q=${encodeURIComponent('Dumnezeu')}`,
        )
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json).toHaveProperty('data')
      })
      await test.step('GET /api/bible/search works for reference search', async () => {
        const response = await request.get(
          `/api/bible/search?q=${encodeURIComponent('Geneza 1:1')}`,
        )
        expect(response.status()).toBe(200)
      })
    })
    await test.step('translations, books and chapters answer, unknown ones 404', async () => {
      await test.step('GET /api/bible/translations returns array', async () => {
        const response = await request.get('/api/bible/translations')
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(Array.isArray(json.data)).toBe(true)
      })
      await test.step('GET /api/bible/translations/:id works for existing translation', async () => {
        const listResponse = await request.get('/api/bible/translations')
        const listJson = await listResponse.json()

        if (listJson.data.length === 0) {
          test.skip(true, 'No translations available')
          return
        }

        const id = listJson.data[0].id
        const response = await request.get(`/api/bible/translations/${id}`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data).toHaveProperty('id')
        expect(json.data.id).toBe(id)
      })
      await test.step('GET /api/bible/translations/:id returns 404 for non-existent', async () => {
        const response = await request.get('/api/bible/translations/999999')
        expect(response.status()).toBe(404)
      })
      await test.step('GET /api/bible/books/:translationId returns books', async () => {
        const translationsResponse = await request.get(
          '/api/bible/translations',
        )
        const translationsJson = await translationsResponse.json()

        if (translationsJson.data.length === 0) {
          test.skip(true, 'No translations available')
          return
        }

        const translationId = translationsJson.data[0].id
        const response = await request.get(`/api/bible/books/${translationId}`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(Array.isArray(json.data)).toBe(true)
        expect(json.data.length).toBeGreaterThan(0)

        // Each book should have id and bookName
        expect(json.data[0]).toHaveProperty('id')
        expect(json.data[0]).toHaveProperty('bookName')
      })
      await test.step('GET /api/bible/chapters/:bookId returns chapters', async () => {
        const translationsResponse = await request.get(
          '/api/bible/translations',
        )
        const translationsJson = await translationsResponse.json()

        if (translationsJson.data.length === 0) {
          test.skip(true, 'No translations available')
          return
        }

        const booksResponse = await request.get(
          `/api/bible/books/${translationsJson.data[0].id}`,
        )
        const booksJson = await booksResponse.json()

        if (booksJson.data.length === 0) {
          test.skip(true, 'No books available')
          return
        }

        const bookId = booksJson.data[0].id
        const response = await request.get(`/api/bible/chapters/${bookId}`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(Array.isArray(json.data)).toBe(true)
        expect(json.data.length).toBeGreaterThan(0)
      })
    })
  })
})

test.describe('Songs and slides API', () => {
  let createdSongId: number
  let songId: number
  let slideId: number

  test.beforeAll(async ({ request }) => {
    const createResponse = await request.post('/api/songs', {
      data: {
        title: `Slide Test ${Date.now()} ${Math.random().toString(36).slice(2)}`,
        slides: [{ content: 'Original slide', type: 'verse' }],
      },
    })
    if ([200, 201].includes(createResponse.status())) {
      const json = await createResponse.json()
      songId = json.data.id
      slideId = json.data.slides[0].id
    }
  })

  test.afterAll(async ({ request }) => {
    if (songId) {
      await request.delete(`/api/songs/${songId}`)
    }
  })

  test('a song and its slides walk their CRUD, and the list filters', async ({
    request,
  }) => {
    await test.step('a song slide is created, cloned and deleted', async () => {
      await test.step('POST /api/song-slides creates a slide', async () => {
        if (!songId) {
          test.skip(true, 'No test song created')
          return
        }

        const response = await request.post('/api/song-slides', {
          data: {
            songId,
            content: 'New slide content',
            type: 'verse',
          },
        })

        expect([200, 201]).toContain(response.status())
        const json = await response.json()
        expect(json.data).toHaveProperty('id')
      })
      await test.step('POST /api/song-slides/:id/clone clones a slide', async () => {
        if (!slideId) {
          test.skip(true, 'No test slide created')
          return
        }

        const response = await request.post(`/api/song-slides/${slideId}/clone`)
        expect([200, 201]).toContain(response.status())

        const json = await response.json()
        expect(json.data).toHaveProperty('id')
        expect(json.data.id).not.toBe(slideId)
      })
      await test.step('DELETE /api/song-slides/:id deletes a slide', async () => {
        if (!songId) {
          test.skip(true, 'No test song created')
          return
        }

        // Create a slide to delete
        const createResponse = await request.post('/api/song-slides', {
          data: {
            songId,
            content: 'To be deleted',
            type: 'verse',
          },
        })
        const { data: created } = await createResponse.json()

        const response = await request.delete(`/api/song-slides/${created.id}`)
        expect(response.status()).toBe(200)
      })
    })
    await test.step('a song walks its CRUD, and the list filters', async () => {
      await test.step('GET /api/songs returns paginated list', async () => {
        const response = await request.get('/api/songs?limit=10&offset=0')
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data).toHaveProperty('songs')
        expect(Array.isArray(json.data.songs)).toBe(true)
        expect(json.data).toHaveProperty('total')
        expect(json.data).toHaveProperty('hasMore')
      })
      await test.step('GET /api/songs with presentedOnly filter', async () => {
        const response = await request.get(
          '/api/songs?presentedOnly=true&limit=5',
        )
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data).toHaveProperty('songs')
        expect(Array.isArray(json.data.songs)).toBe(true)
      })
      await test.step('GET /api/songs with inSchedulesOnly filter', async () => {
        const response = await request.get(
          '/api/songs?inSchedulesOnly=true&limit=5',
        )
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data).toHaveProperty('songs')
        expect(Array.isArray(json.data.songs)).toBe(true)
      })
      await test.step('POST /api/songs creates a song', async () => {
        const response = await request.post('/api/songs', {
          data: {
            title: `E2E Unique Song ${Date.now()} ${Math.random().toString(36).slice(2)}`,
            slides: [
              { content: 'API test verse 1', type: 'verse' },
              { content: 'API test chorus', type: 'chorus' },
            ],
          },
        })

        expect([200, 201, 409]).toContain(response.status())
        if (response.status() === 409) {
          test.skip(true, 'Duplicate song title detected')
          return
        }
        const json = await response.json()
        expect(json.data).toHaveProperty('id')
        createdSongId = json.data.id
      })
      await test.step('GET /api/songs/:id returns song with slides', async () => {
        if (!createdSongId) {
          test.skip(true, 'No test song created')
          return
        }

        const response = await request.get(`/api/songs/${createdSongId}`)
        expect(response.status()).toBe(200)

        const json = await response.json()
        expect(json.data.id).toBe(createdSongId)
        expect(json.data).toHaveProperty('slides')
        expect(json.data.slides.length).toBeGreaterThan(0)
      })
      await test.step('GET /api/songs/:id returns 404 for non-existent', async () => {
        const response = await request.get('/api/songs/999999')
        expect(response.status()).toBe(404)
      })
      await test.step('DELETE /api/songs/:id deletes the song', async () => {
        if (!createdSongId) {
          test.skip(true, 'No test song to delete')
          return
        }

        const response = await request.delete(`/api/songs/${createdSongId}`)
        expect(response.status()).toBe(200)
      })
    })
  })
})
