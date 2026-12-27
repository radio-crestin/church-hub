import { expect, test } from '@playwright/test'

test.describe('Schedule Management - API', () => {
  const testScheduleIds: number[] = []
  const testSongIds: number[] = []

  test.afterAll(async ({ request }) => {
    for (const id of testScheduleIds) {
      await request.delete(`/api/schedules/${id}`)
    }
    for (const id of testSongIds) {
      await request.delete(`/api/songs/${id}`)
    }
  })

  test('a program walks its CRUD: items added, updated, removed, reordered; search and 404', async ({
    request,
  }) => {
    await test.step('can list all schedules', async () => {
      const response = await request.get('/api/schedules')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('can create a new schedule', async () => {
      const response = await request.post('/api/schedules', {
        data: {
          title: `E2E Test Schedule ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })

      expect([200, 201]).toContain(response.status())
      const json = await response.json()
      expect(json).toHaveProperty('data')
      expect(json.data).toHaveProperty('id')
      expect(json.data).toHaveProperty('title')

      testScheduleIds.push(json.data.id)
    })
    await test.step('can get a schedule by ID with items', async () => {
      // Create a schedule first
      const createResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Get Schedule ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: created } = await createResponse.json()
      testScheduleIds.push(created.id)

      const getResponse = await request.get(`/api/schedules/${created.id}`)
      expect(getResponse.status()).toBe(200)

      const json = await getResponse.json()
      expect(json.data).toHaveProperty('id')
      expect(json.data.id).toBe(created.id)
    })
    await test.step('can add a song item to schedule', async () => {
      // Create a schedule
      const scheduleResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Add Item ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: schedule } = await scheduleResponse.json()
      testScheduleIds.push(schedule.id)

      const songResponse = await request.post('/api/songs', {
        data: {
          title: `E2E Scheduled Song ${Date.now()}`,
          slides: [{ content: 'Slide one', type: 'verse' }],
        },
      })
      const songId = (await songResponse.json()).data.id
      testSongIds.push(songId)

      // Add the song to the schedule
      const addResponse = await request.post(
        `/api/schedules/${schedule.id}/items`,
        {
          data: { songId },
        },
      )

      expect([200, 201]).toContain(addResponse.status())
      const addJson = await addResponse.json()
      expect(addJson.data).toHaveProperty('id')
    })
    await test.step('can add a standalone slide item to schedule', async () => {
      const scheduleResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Slide Item ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: schedule } = await scheduleResponse.json()
      testScheduleIds.push(schedule.id)

      const addResponse = await request.post(
        `/api/schedules/${schedule.id}/items`,
        {
          data: {
            slideType: 'custom',
            slideContent: 'Custom announcement text',
          },
        },
      )

      expect([200, 201]).toContain(addResponse.status())
      const addJson = await addResponse.json()
      expect(addJson.data).toHaveProperty('id')
    })
    await test.step('can update a standalone slide in schedule', async () => {
      const scheduleResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Update Item ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: schedule } = await scheduleResponse.json()
      testScheduleIds.push(schedule.id)

      // Add a slide item
      const addResponse = await request.post(
        `/api/schedules/${schedule.id}/items`,
        {
          data: {
            slideType: 'custom',
            slideContent: 'Original content',
          },
        },
      )
      const { data: item } = await addResponse.json()

      // Update it
      const updateResponse = await request.put(
        `/api/schedules/${schedule.id}/items/${item.id}`,
        {
          data: {
            slideType: 'custom',
            slideContent: 'Updated content',
          },
        },
      )

      expect(updateResponse.status()).toBe(200)
    })
    await test.step('can remove an item from schedule', async () => {
      const scheduleResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Remove Item ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: schedule } = await scheduleResponse.json()
      testScheduleIds.push(schedule.id)

      const addResponse = await request.post(
        `/api/schedules/${schedule.id}/items`,
        {
          data: {
            slideType: 'custom',
            slideContent: 'To be removed',
          },
        },
      )
      const { data: item } = await addResponse.json()

      const deleteResponse = await request.delete(
        `/api/schedules/${schedule.id}/items/${item.id}`,
      )
      expect(deleteResponse.status()).toBe(200)
    })
    await test.step('can reorder schedule items', async () => {
      const scheduleResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Reorder Items ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: schedule } = await scheduleResponse.json()
      testScheduleIds.push(schedule.id)

      // Add multiple items
      const item1 = await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { slideType: 'custom', slideContent: 'Item 1' },
      })
      const item2 = await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { slideType: 'custom', slideContent: 'Item 2' },
      })
      const item3 = await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { slideType: 'custom', slideContent: 'Item 3' },
      })

      const id1 = (await item1.json()).data.id
      const id2 = (await item2.json()).data.id
      const id3 = (await item3.json()).data.id

      // Reverse order
      const reorderResponse = await request.put(
        `/api/schedules/${schedule.id}/items/reorder`,
        {
          data: { itemIds: [id3, id2, id1] },
        },
      )

      expect(reorderResponse.status()).toBe(200)
    })
    await test.step('can delete a schedule', async () => {
      const createResponse = await request.post('/api/schedules', {
        data: {
          title: `E2E Delete Schedule ${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
        },
      })
      const { data: created } = await createResponse.json()

      const deleteResponse = await request.delete(
        `/api/schedules/${created.id}`,
      )
      expect(deleteResponse.status()).toBe(200)

      // Verify deleted
      const getResponse = await request.get(`/api/schedules/${created.id}`)
      expect(getResponse.status()).toBe(404)
    })
    await test.step('can search schedules', async () => {
      const response = await request.get('/api/schedules/search?q=test')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
      expect(Array.isArray(json.data)).toBe(true)
    })
    await test.step('getting non-existent schedule returns 404', async () => {
      const response = await request.get('/api/schedules/999999')
      expect(response.status()).toBe(404)
    })
  })
})
