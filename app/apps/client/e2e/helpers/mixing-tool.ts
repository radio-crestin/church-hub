import { type APIRequestContext, expect } from '@playwright/test'

/** Runs a mixing tool through its REST twin, whatever it answers. */
export async function tryTool(
  request: APIRequestContext,
  name: string,
  input: object = {},
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  const res = await request.post(`/api/mixing/tools/${name}`, {
    data: input,
    headers,
  })
  return { status: res.status(), body: await res.text() }
}

/** Runs a mixing tool that must work, and gives its answer. */
export async function runTool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
  headers: Record<string, string> = {},
): Promise<T> {
  const { status, body } = await tryTool(request, name, input, headers)
  expect(status, `${name} ${JSON.stringify(input)}: ${body}`).toBe(200)
  return JSON.parse(body).data as T
}
