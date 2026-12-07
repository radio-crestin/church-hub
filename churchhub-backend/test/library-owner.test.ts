import { expect, test } from 'bun:test'
import { churchOfSource } from '../src/library/churchOfSource'
import {
  claimLibrary,
  forgetLibraryOwner,
  isOwnedLibraryId,
  readLibraryOwner,
} from '../src/library/libraryOwner'
import { memoryStore } from './helpers/memoryStore'

/**
 * A current app's share (`lib_…`) names nothing of its church: the service
 * records which church claimed it on its first write, in its private
 * store, and no other church can take it over. Run with `bun test`.
 */

const SHARE = 'lib_0123456789abcdefABCD-_'

test('a current share id is recognised, and never read as a church prefix', () => {
  expect(isOwnedLibraryId(SHARE)).toBe(true)
  // Its 17th character may be '-': the owner record decides, not the id.
  expect(isOwnedLibraryId('lib_0123456789ab-defABCD-_')).toBe(true)
  expect(isOwnedLibraryId('AAAAAAAAAAAAAAAA-share1')).toBe(false)
  expect(isOwnedLibraryId('church-hub')).toBe(false)
  expect(churchOfSource('AAAAAAAAAAAAAAAA-share1')).toBe('AAAAAAAAAAAAAAAA')
})

test('the first church to write a share owns it; another church is refused', async () => {
  const store = memoryStore()
  expect(await readLibraryOwner(store, SHARE)).toBeNull()
  await claimLibrary(store, SHARE, 'church-a')
  expect(await readLibraryOwner(store, SHARE)).toBe('church-a')
  // The same church again: fine.
  await claimLibrary(store, SHARE, 'church-a')
  await expect(claimLibrary(store, SHARE, 'church-b')).rejects.toMatchObject({
    status: 403,
  })
  expect(await readLibraryOwner(store, SHARE)).toBe('church-a')
})

test('the owner is kept privately and forgotten with the share', async () => {
  const store = memoryStore()
  await claimLibrary(store, SHARE, 'church-a')
  expect(store.bucket.keys().filter((key) => key.startsWith('libraries/'))).toEqual([])
  await forgetLibraryOwner(store, SHARE)
  expect(await readLibraryOwner(store, SHARE)).toBeNull()
})
