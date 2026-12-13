/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Notarizes a file with Apple and staples the ticket to it. Tauri does this
 * for the .app but only signs the DMG; a DMG Gatekeeper opens without a
 * network check needs its own ticket. On a refusal, Apple's log says why.
 */
import { execFileSync } from 'node:child_process'

import type { NotaryKey } from './macosSigningEnv'

function notarytool(args: string[], notary: NotaryKey): string {
  return execFileSync(
    'xcrun',
    [
      'notarytool',
      ...args,
      '--key',
      notary.keyPath,
      '--key-id',
      notary.keyId,
      '--issuer',
      notary.issuer,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'], timeout: 60 * 60_000 },
  ).toString()
}

export function notarizeAndStaple(file: string, notary: NotaryKey): void {
  console.log(`\n$ xcrun notarytool submit ${file} --wait`)
  const result = JSON.parse(
    notarytool(['submit', file, '--wait', '--output-format', 'json'], notary),
  ) as { id: string; status: string }
  console.log(`notarytool: ${result.status} (submission ${result.id})`)
  if (result.status !== 'Accepted') {
    console.error(notarytool(['log', result.id], notary))
    throw new Error(`Apple did not notarize ${file}: ${result.status}`)
  }
  execFileSync('xcrun', ['stapler', 'staple', file], {
    stdio: 'inherit',
    timeout: 300_000,
  })
}
