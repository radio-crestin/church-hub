import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { isWritingCloudMediaCopy } from './cloudMediaCopy'
import { keepCloudMediaCopy } from './keepCloudMediaCopy'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'

/**
 * A gallery file passed on from the church's bucket is copied as it goes
 * (keepCloudMediaCopy), at the reader's pace: no side is held in memory
 * for the other, a failing copy never stops the reader, a second request
 * never starts a second writer, and a reader that leaves lets the copy go.
 * Guards what no e2e can see (memory held by a stream). Run with
 * `bun test src/service/cloud-media` from apps/server.
 */
const ID = '11111111-2222-4333-8444-555555555555.mp4'
const CHUNK = new Uint8Array(64 * 1024).fill(7)
const CHUNKS = 32

let dataDir = ''
const realDatabasePath = process.env.DATABASE_PATH

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'cloud-media-copy-'))
  process.env.DATABASE_PATH = join(dataDir, 'app.db')
})
afterEach(() => {
  process.env.DATABASE_PATH = realDatabasePath
  rmSync(dataDir, { recursive: true, force: true })
})

/** A bucket body of CHUNKS chunks that counts how many were pulled from it. */
function bucketBody() {
  const counts = { pulled: 0, cancelled: false }
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (counts.pulled === CHUNKS) return controller.close()
        counts.pulled++
        controller.enqueue(CHUNK)
      },
      cancel() {
        counts.cancelled = true
      },
    },
    { highWaterMark: 0 },
  )
  return { body, counts }
}

const whole = new Uint8Array(CHUNK.length * CHUNKS).fill(7)
const entry = {
  hash: createHash('sha256').update(whole).digest('hex'),
  size: whole.length,
  type: 'video/mp4',
  url: 'https://bucket.invalid/media/x',
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

/** Once the copy is no longer being written: in the gallery, or given up. */
async function copyLetGo() {
  while (isWritingCloudMediaCopy(ID)) await settle()
}

test('a copy that cannot be written holds nothing back and the reader gets every byte', async () => {
  // The gallery folder can't be made: a file is in its way.
  writeFileSync(join(dataDir, 'media'), '')
  const { body, counts } = bucketBody()
  const served = keepCloudMediaCopy(ID, entry, body, true)
  const reader = (served as ReadableStream<Uint8Array>).getReader()

  let received = 0
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    received += read.value.length
    await settle()
    // Read at the reader's pace: never more than a chunk ahead of it.
    expect(counts.pulled * CHUNK.length - received).toBeLessThanOrEqual(
      CHUNK.length,
    )
  }
  expect(received).toBe(whole.length)
  expect(isWritingCloudMediaCopy(ID)).toBe(false)
  expect(existsSync(resolveBackgroundMediaPath(ID))).toBe(false)
})

test('a slow reader is never outrun by the copy: nothing piles up for it', async () => {
  const { body, counts } = bucketBody()
  const served = keepCloudMediaCopy(ID, entry, body, true)
  const reader = (served as ReadableStream<Uint8Array>).getReader()
  let received = 0
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    received += read.value.length
    // The copy writes to disk much faster than this reader reads.
    await settle()
    expect(counts.pulled * CHUNK.length - received).toBeLessThanOrEqual(
      CHUNK.length,
    )
  }
  await copyLetGo()
  expect(existsSync(resolveBackgroundMediaPath(ID))).toBe(true)
})

test('a second request while one copies starts no second writer', async () => {
  const first = bucketBody()
  const second = bucketBody()
  const copying = keepCloudMediaCopy(ID, entry, first.body, true)
  expect(copying).not.toBe(first.body)
  expect(isWritingCloudMediaCopy(ID)).toBe(true)
  // Passed on as it is: nothing tees or copies it.
  expect(keepCloudMediaCopy(ID, entry, second.body, true)).toBe(second.body)

  await new Response(copying).arrayBuffer()
  // Read to the end, the copy is still checked: a request meanwhile starts
  // no second writer either.
  const late = bucketBody()
  expect(keepCloudMediaCopy(ID, entry, late.body, true)).toBe(late.body)
  await copyLetGo()
  expect(existsSync(resolveBackgroundMediaPath(ID))).toBe(true)
  // The copy is there: a later request is passed on as it is too.
  const third = bucketBody()
  expect(keepCloudMediaCopy(ID, entry, third.body, true)).toBe(third.body)
})

test('a reader that leaves stops the bucket read and lets the copy go', async () => {
  const { body, counts } = bucketBody()
  const served = keepCloudMediaCopy(ID, entry, body, true)
  const reader = (served as ReadableStream<Uint8Array>).getReader()
  await reader.read()
  await reader.cancel()
  await settle()
  expect(counts.cancelled).toBe(true)
  expect(counts.pulled).toBeLessThanOrEqual(2)
  expect(isWritingCloudMediaCopy(ID)).toBe(false)
  expect(existsSync(resolveBackgroundMediaPath(ID))).toBe(false)
})
