/** Release passwords in the macOS Keychain, under one service name. */
import { execFileSync } from 'node:child_process'

const SERVICE = 'church-hub-signing'

export function readKeychainSecret(account: string): string {
  return execFileSync(
    'security',
    ['find-generic-password', '-s', SERVICE, '-a', account, '-w'],
    { stdio: ['ignore', 'pipe', 'pipe'], timeout: 10_000 },
  )
    .toString()
    .trim()
}

export function storeKeychainSecret(account: string, secret: string): void {
  execFileSync(
    'security',
    ['add-generic-password', '-U', '-s', SERVICE, '-a', account, '-w', secret],
    { stdio: 'pipe', timeout: 10_000 },
  )
}
