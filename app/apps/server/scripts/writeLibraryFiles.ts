import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { LibraryFiles } from '@church-hub/song-formats'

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
  const folder = `libraries/${manifest.sourceId}`
  const files: [string, string | Uint8Array][] = [
    [`${folder}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`],
    ...[...shards].map(([path, bytes]): [string, Uint8Array] => [
      `${folder}/${path}`,
      bytes,
    ]),
  ]
  for (const [key, body] of files) {
    const target = join(outDir, key)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
  }
  return files.map(([key]) => key)
}
