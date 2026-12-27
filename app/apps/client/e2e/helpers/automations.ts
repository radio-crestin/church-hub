import { type APIRequestContext, expect } from '@playwright/test'

export interface TestValue {
  target: { kind: string; number?: number }
  param: string
  value: unknown
}

export interface TestAutomation {
  trigger:
    | { kind: 'always' }
    | { kind: 'scene'; scenes: string[] }
    | { kind: 'song'; songIds: number[] }
  values: TestValue[]
  mixer?: { kind: string; id: string } | null
  atEnd?: 'restore' | 'leave'
  enabled?: boolean
}

export interface TestItem {
  key: string
  type: string
  enabled: boolean
  paused: boolean
  canChange: boolean
  problems: { kind: string }[]
  what: { kind: string } & Record<string, unknown>
}

export interface TestRun {
  id: number
  automations: string[]
  cause: Record<string, unknown>
  result: Record<string, unknown> & {
    changes?: { target: TestValue['target']; param: string }[]
    leftAlone?: { target: TestValue['target']; param: string }[]
  }
  changeGroup: string | null
  undone: boolean
}

/** What the API takes: a mixer automation that is on, for the mixer connected, and gives back what it set. */
export const mixerInput = (automation: TestAutomation) => ({
  mixer: null,
  atEnd: 'restore',
  enabled: true,
  ...automation,
})

/** Saves a mixer automation (a new one without an id); returns its id. */
export async function saveMixerAutomation(
  request: APIRequestContext,
  automation: TestAutomation,
  id?: number,
): Promise<number> {
  const options = { data: mixerInput(automation) }
  const res = id
    ? await request.put(`/api/automations/mixer/${id}`, options)
    : await request.post('/api/automations/mixer', options)
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data.id as number
}

/** Everything the Automations page lists, and what is paused. */
export async function readAutomations(request: APIRequestContext) {
  const res = await request.get('/api/automations')
  expect(res.status()).toBe(200)
  return (await res.json()).data as {
    items: TestItem[]
    paused: string[]
    canPause: string[]
    trying: { endsInMs: number } | null
  }
}

/** One automation of the list, by its key; undefined when it isn't there. */
export const readAutomation = async (request: APIRequestContext, key: string) =>
  (await readAutomations(request)).items.find((item) => item.key === key)

/** What the automations did last, the newest first. */
export async function readRuns(request: APIRequestContext): Promise<TestRun[]> {
  const res = await request.get('/api/automations/runs')
  expect(res.status()).toBe(200)
  return (await res.json()).data.runs
}

export async function pauseAutomations(
  request: APIRequestContext,
  types: string[],
  paused: boolean,
) {
  const res = await request.put('/api/automations/paused', {
    data: { types, paused },
  })
  expect(res.status(), await res.text()).toBe(200)
}

export async function switchAutomation(
  request: APIRequestContext,
  key: string,
  enabled: boolean,
) {
  const path = `/api/automations/items/${encodeURIComponent(key)}`
  const res = await request.put(path, { data: { enabled } })
  expect(res.status(), await res.text()).toBe(200)
}

/** Nothing paused, no try, and no mixer automation left: the next spec's mixer is its own. */
export async function clearMixerAutomations(request: APIRequestContext) {
  await request.delete('/api/automations/mixer/try')
  const { items, paused } = await readAutomations(request)
  if (paused.length > 0) await pauseAutomations(request, paused, false)
  for (const { key, type } of items) {
    if (type !== 'mixer') continue
    const res = await request.delete(
      `/api/automations/${key.replace(':', '/')}`,
    )
    expect(res.ok()).toBe(true)
  }
}
