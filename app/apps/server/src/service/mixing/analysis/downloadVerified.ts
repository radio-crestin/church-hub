import { createHash } from 'node:crypto'

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `Could not download ${url}: ${response.status} ${response.statusText}`,
    )
  }
  return Buffer.from(await response.arrayBuffer())
}

/** A release file, checked against the `.sha256` published beside it. */
export async function downloadVerified(url: string): Promise<Buffer> {
  const [file, sums] = await Promise.all([
    download(url),
    download(`${url}.sha256`),
  ])
  const expected = sums.toString('utf-8').trim().split(/\s+/)[0]
  const actual = createHash('sha256').update(file).digest('hex')
  if (expected !== actual) {
    throw new Error(
      `${url} did not match its published checksum (${actual} vs ${expected})`,
    )
  }
  return file
}
