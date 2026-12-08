import { type APIRequestContext, expect } from '@playwright/test'

/** An app setting as the server has it, or null when it has none. */
async function readAppSetting(
  api: APIRequestContext,
  key: string,
): Promise<string | null> {
  const response = await api.get(`/api/settings/app_settings/${key}`)
  if (!response.ok()) return null
  return ((await response.json()).data?.value as string | undefined) ?? null
}

/**
 * Notes the app settings `keys` as the server has them now; the function it
 * resolves to puts them back. Each worker's specs share one server and
 * database, so a setting a spec changes would change what later specs see.
 */
export async function rememberAppSettings(
  api: APIRequestContext,
  keys: string[],
): Promise<() => Promise<void>> {
  const before = await Promise.all(keys.map((key) => readAppSetting(api, key)))
  return async () => {
    for (const [index, key] of keys.entries()) {
      const value = before[index]
      const response =
        value === null
          ? await api.delete(`/api/settings/app_settings/${key}`)
          : await api.post('/api/settings/app_settings', {
              data: { key, value },
            })
      expect(response.ok() || response.status() === 404).toBe(true)
    }
  }
}
