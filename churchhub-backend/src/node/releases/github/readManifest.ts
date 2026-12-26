import { createHash } from 'node:crypto'
import type { UpdaterManifest } from '../../../releases/types'
import { readWithin } from '../readWithin'
import type { ReleaseSettings } from '../releaseSettings'
import { downloadFile } from './downloadFile'
import type { PublishedFile } from './publishedRelease'

const MAX_BYTES = 1024 * 1024

interface TauriManifest {
  version?: unknown
  notes?: unknown
  pub_date?: unknown
  platforms?: Record<string, { signature?: unknown; url?: unknown }>
}

/**
 * A version's published latest.json, checked: its own bytes, and that it is
 * of this version. Of each platform's file only the name is kept: the hub
 * gives its own address for it.
 */
export async function readManifest(
  settings: ReleaseSettings,
  tag: string,
  file: PublishedFile
): Promise<UpdaterManifest> {
  if (file.size > MAX_BYTES) throw new Error(`${tag}'s latest.json is ${file.size} bytes`)
  const body = await downloadFile(settings, tag, file)
  const bytes = await readWithin(new Response(body), MAX_BYTES)
  if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
    throw new Error(`${tag}'s latest.json is not the published file: its SHA-256 differs`)
  }
  const manifest = JSON.parse(new TextDecoder().decode(bytes)) as TauriManifest
  const version = String(manifest.version).replace(/^v/, '')
  if (`v${version}` !== tag) throw new Error(`${tag}'s latest.json is of ${version}`)
  return {
    sha256: file.sha256,
    version,
    notes: String(manifest.notes ?? ''),
    pubDate: String(manifest.pub_date ?? ''),
    platforms: Object.fromEntries(
      Object.entries(manifest.platforms ?? {}).map(([platform, { signature, url }]) => [
        platform,
        {
          signature: String(signature),
          file: decodeURIComponent(new URL(String(url)).pathname.split('/').at(-1) ?? ''),
        },
      ])
    ),
  }
}
