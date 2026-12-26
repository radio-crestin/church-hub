import { type APIRequestContext, expect } from '@playwright/test'

/** Adds a scene to Church Hub, as OBS would tell of it; returns its id. */
export async function createScene(
  request: APIRequestContext,
  sceneName: string,
): Promise<number> {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data.id as number
}

/** Switches to a scene from Church Hub; OBS needn't be connected. */
export async function selectScene(
  request: APIRequestContext,
  sceneName: string,
) {
  const path = `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`
  expect((await request.post(path)).ok()).toBe(true)
}
