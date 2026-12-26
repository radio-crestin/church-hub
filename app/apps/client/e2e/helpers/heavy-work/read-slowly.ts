import { setTimeout as sleep } from 'node:timers/promises'
import { expect } from '@playwright/test'

const READ_MIB = 12
const PAUSE_MS = 20

/**
 * Reads the start of a file as a phone on a slow connection does: a little,
 * then nothing for a while, and lets go before the end. What came is right.
 */
export async function readSlowly(
  url: string,
  cookie: string,
  file: Buffer,
): Promise<void> {
  const leaves = new AbortController()
  const { status, body } = await fetch(url, {
    headers: { cookie },
    signal: leaves.signal,
  })
  expect(status).toBe(200)
  let at = 0
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    expect(file.subarray(at, at + chunk.length).equals(chunk)).toBe(true)
    at += chunk.length
    if (at >= READ_MIB * 1024 * 1024) break
    await sleep(PAUSE_MS)
  }
  leaves.abort()
}
