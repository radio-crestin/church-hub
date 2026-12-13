import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import type { LibraryFiles } from '@church-hub/song-formats'

/** A library's id as its folder in the bucket: lowercase letters, digits and dashes. */
const SOURCE_ID = /^[a-z0-9-]+$/

/** `key` under `outDir`; throws for a key that would land outside it. */
function fileIn(outDir: string, key: string): string {
  const root = resolve(outDir)
  const target = resolve(root, key)
  if (!target.startsWith(root + sep)) {
    throw new Error(`${key} is outside ${outDir}`)
  }
  return target
}

/**
 * A built library written under `outDir` at the keys the public bucket
 * serves it from: `libraries/<sourceId>/manifest.json` and its shards
 * beside it (`libraries/<sourceId>/shards/<hash>.json.gz`). Returns the
 * files written, relative to `outDir`.
 */
export function writeLibraryFiles(
  outDir: string,
  { manifest, shards }: LibraryFiles,
): string[] {
  if (!SOURCE_ID.test(manifest.sourceId)) {
    throw new Error(
      `Library id "${manifest.sourceId}": use lowercase letters, digits and dashes`,
    )
  }
  const folder = `libraries/${manifest.sourceId}`
  const files: [string, string | Uint8Array][] = [
    [`${folder}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`],
    ...[...shards].map(([path, bytes]): [string, Uint8Array] => [
      `${folder}/${path}`,
      bytes,
    ]),
  ]
  for (const [key, body] of files) {
    const target = fileIn(outDir, key)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
  }
  return files.map(([key]) => key)
}
