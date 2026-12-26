import { type APIResponse, expect } from '@playwright/test'

/** An answer's data; fails with what the server said when it is an error. */
export async function answerOf<T>(response: APIResponse): Promise<T> {
  const text = await response.text()
  expect(response.ok(), `${response.url()}: ${response.status()} ${text}`).toBe(
    true,
  )
  return (JSON.parse(text) as { data: T }).data
}
