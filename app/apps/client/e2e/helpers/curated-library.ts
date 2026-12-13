import {
  type LibraryManifest,
  type LibraryShard,
  readLibraryShard,
} from '@church-hub/song-formats'
import { type APIRequestContext, request as browsers } from '@playwright/test'

import type { FakeS3 } from './fake-s3'
import { SYNC_BUCKET } from './sync-service'

/** The curated Church Hub Library as any reader sees it in the bucket. */
export async function readCuratedLibrary(s3: FakeS3): Promise<{
  manifest: LibraryManifest | null
  shards: LibraryShard[]
}> {
  const base = `${s3.endpoint}/${SYNC_BUCKET}/libraries/church-hub`
  const response = await fetch(`${base}/manifest.json`)
  if (!response.ok) return { manifest: null, shards: [] }
  const manifest = (await response.json()) as LibraryManifest
  const shards = []
  for (const entry of manifest.shards) {
    const bytes = new Uint8Array(
      await (await fetch(`${base}/${entry.path}`)).arrayBuffer(),
    )
    shards.push(await readLibraryShard(bytes, entry))
  }
  return { manifest, shards }
}

/** A submission waiting for a curator, as the service keeps it. */
export interface PendingSubmission {
  title: string
  xml: string
  note: string | null
  batchId: string
}

/** The songs churches sent, waiting in the service's private queue. */
export function readPendingSubmissions(s3: FakeS3): PendingSubmission[] {
  const prefix = `/${SYNC_BUCKET}/submissions/pending/`
  return [...s3.objects]
    .filter(([key]) => key.startsWith(prefix))
    .map(([, body]) => JSON.parse(body.toString('utf8')) as PendingSubmission)
}

/**
 * A Google sign-in followed by hand up to the PC's callback, in a browser
 * of its own (better-auth's cookies kept between its hops), whose ticket
 * is returned instead of handed to the PC: a spec calls the service's
 * curator routes (kept for released apps) with it.
 */
export async function takeCuratorTicket(
  request: APIRequestContext,
): Promise<string> {
  const started = await request.post('/api/sync/cloud/owner/sign-in', {
    data: { intent: 'manage' },
  })
  let url: string = (await started.json()).data.authUrl
  const browser = await browsers.newContext()
  try {
    for (let hop = 0; hop < 8; hop++) {
      const ticket = new URL(url).searchParams.get('ticket')
      if (ticket) return ticket
      const response = await browser.get(url, { maxRedirects: 0 })
      const next = response.headers().location
      if (!next) throw new Error(`sign-in stopped at ${response.status()}`)
      url = new URL(next, url).toString()
    }
  } finally {
    await browser.dispose()
  }
  throw new Error('sign-in never reached the callback')
}
