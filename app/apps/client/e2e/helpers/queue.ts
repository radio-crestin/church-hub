import { type APIRequestContext, expect } from '@playwright/test'

/** The queue's id and its songs, in their order. */
export async function queueSongs(request: APIRequestContext) {
  const queue = (await (await request.get('/api/schedules/queue')).json()).data
  const { data } = await (
    await request.get(`/api/schedules/${queue.id}`)
  ).json()
  return {
    id: queue.id as number,
    songIds: (data.items as { songId: number | null }[]).map((i) => i.songId),
  }
}

/** Empties the queue, then fills it with these songs; its id. */
export async function setQueue(request: APIRequestContext, songIds: number[]) {
  const { id } = await queueSongs(request)
  await request.put(`/api/schedules/${id}/items/replace`, {
    data: { items: [] },
  })
  for (const songId of songIds) {
    const added = await request.post(`/api/schedules/${id}/items`, {
      data: { songId },
    })
    expect(added.ok()).toBe(true)
  }
  return id
}
