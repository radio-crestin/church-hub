import { gunzipSync } from 'node:zlib'
import { expect } from '@playwright/test'

/** A change a church's device published to its bucket. */
export interface Change {
  type: string
  uuid: string
  op: 'upsert' | 'delete'
  version: number
  author: string | null
  data?: Record<string, unknown>
}

interface Ref {
  seq: number
  key: string
}

async function readGzip<T>(url: string): Promise<T> {
  const response = await fetch(url)
  expect(response.status).toBe(200)
  return JSON.parse(
    gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8'),
  ) as T
}

/**
 * Every change published since the church started, oldest first: its
 * segments, as head.json lists them (a spec's service never compacts them
 * with `SYNC_COMPACT_AFTER` set high).
 */
export async function published(readUrl: string): Promise<Change[]> {
  const head = (await (await fetch(`${readUrl}/head.json`)).json()) as {
    segments: Ref[]
  }
  const changes: Change[] = []
  for (const ref of head.segments) {
    changes.push(
      ...(await readGzip<{ changes: Change[] }>(`${readUrl}/${ref.key}`))
        .changes,
    )
  }
  return changes
}
