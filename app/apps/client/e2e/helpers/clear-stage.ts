import { type APIRequestContext, expect } from '@playwright/test'

interface StageNow {
  mics: { id: string }[]
  sources: { id: string }[]
  performers: { performerId: string }[]
}

interface Book {
  performers: { id: string; name: string }[]
  notInRoom: { id: string; name: string }[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/**
 * Empties the active room's stage (its mics, sources and who stands there)
 * and removes the performers named here from the book. The test database
 * outlives a run, and the stage and the book are shared by every spec on a
 * worker: a singer left on the stage by a spec that stopped midway turns the
 * next console-setup plan into a re-patch, and a performer left in the book
 * is linked by the next apply instead of created. A spec that plans from the
 * stage starts here, so it passes in any order, on a retry and after a
 * killed run.
 */
export async function clearStage(
  request: APIRequestContext,
  performerNames: string[] = [],
) {
  const stage = await tool<StageNow>(request, 'stage_get')
  for (const link of stage.performers)
    await tool(request, 'room_unlink_performer', {
      performerId: link.performerId,
    })
  for (const mic of stage.mics)
    await tool(request, 'room_remove_mic', { micId: mic.id })
  for (const source of stage.sources)
    await tool(request, 'room_remove_source', { sourceId: source.id })

  const book = await tool<Book>(request, 'performer_list')
  const left = [...book.performers, ...book.notInRoom].filter((p) =>
    performerNames.includes(p.name),
  )
  for (const performer of left)
    await tool(request, 'performer_remove', {
      performerId: performer.id,
      confirm: true,
    })

  const after = await tool<StageNow>(request, 'stage_get')
  expect(after).toMatchObject({ mics: [], sources: [], performers: [] })
}
