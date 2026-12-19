import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * On macOS the key sealing saved secrets never touches the Keychain: the
 * app is not code-signed, so the Keychain would ask for the user's password
 * after every update. Even when told to use the OS store, the server keeps
 * the key in secret-key.json, out of Time Machine, and adds no Keychain
 * item. An install whose key an older version put in the Keychain starts
 * without reading it: a new key, and the secrets sealed with the old one
 * are listed to set up again.
 */

test.skip(process.platform !== 'darwin', 'the Keychain is macOS only')
test.describe.configure({ mode: 'serial', timeout: 600_000 })

interface KeyFile {
  id: string
  store: 'os' | 'file'
  key?: string
}

let server: ExtraServer

const keyFilePath = () => join(server.dataDir, 'secret-key.json')
const readKeyFile = () =>
  JSON.parse(readFileSync(keyFilePath(), 'utf8')) as KeyFile

/** Attributes only (no -g/-w), so the lookup itself never prompts. */
function inKeychain(keyId: string): boolean {
  try {
    execFileSync(
      '/usr/bin/security',
      ['find-generic-password', '-s', 'Church Hub', '-a', `data-key-${keyId}`],
      { stdio: 'pipe', timeout: 10_000 },
    )
    return true
  } catch {
    return false
  }
}

const excludedFromTimeMachine = (path: string) =>
  execFileSync('/usr/bin/tmutil', ['isexcluded', path], {
    encoding: 'utf8',
    timeout: 10_000,
  }).includes('[Excluded]')

async function secretStoreStatus() {
  const api = await server.adminRequest()
  const status = (await (await api.get('/api/secret-store')).json()).data
  await api.dispose()
  return status
}

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start({ CHURCH_HUB_SECRET_STORE: 'os' })
})

test.afterAll(async () => {
  await server?.dispose()
})

test('the data key stays in a file, out of the Keychain and Time Machine; a key an older version kept in the Keychain is never read', async () => {
  await test.step('a new install keeps its key in a file, out of the Keychain and Time Machine', async () => {
    const keyFile = readKeyFile()
    expect(keyFile.store).toBe('file')
    expect(inKeychain(keyFile.id)).toBe(false)
    await expect
      .poll(() => excludedFromTimeMachine(keyFilePath()), { timeout: 15_000 })
      .toBe(true)
    expect(await secretStoreStatus()).toEqual({
      keptIn: 'file',
      locked: false,
      resetFeatures: [],
    })
  })

  await test.step('a key an older version kept in the Keychain is never read: a new key, and what to set up again', async () => {
    await server.stop()
    const old = readKeyFile()
    writeFileSync(keyFilePath(), JSON.stringify({ id: old.id, store: 'os' }))

    await server.start({ CHURCH_HUB_SECRET_STORE: 'os' })

    expect(server.log).toContain('which Church Hub no longer reads')
    const renewed = readKeyFile()
    expect(renewed).toMatchObject({ store: 'file' })
    expect(renewed.id).not.toBe(old.id)
    expect(inKeychain(renewed.id)).toBe(false)
    const status = await secretStoreStatus()
    expect(status).toMatchObject({ keptIn: 'file', locked: false })
    expect(status.resetFeatures).toContain('users')
  })
})
