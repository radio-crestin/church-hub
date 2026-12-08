import { type APIRequestContext, expect } from '@playwright/test'

/** A device of the PC's cloud church for `userId`: its join link. */
export async function mintDevice(
  api: APIRequestContext,
  userId: number,
  name: string,
): Promise<string> {
  const device = await api.post('/api/sync/cloud/devices', {
    data: { userId, name },
  })
  expect(device.status()).toBe(201)
  return (await device.json()).data.joinUrl as string
}
