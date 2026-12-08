import { expect, test } from 'bun:test'
import { checkSlug } from '../src/churchProfile/checkSlug'
import { churchMatch, readPublicChurch } from '../src/churchProfile/publicChurch'
import { setChurchProfile } from '../src/churchProfile/setChurchProfile'
import { churchSlug, slugify } from '../src/churchProfile/slugify'
import type { OwnerIdentity } from '../src/sync/owner/OwnerIdentity'
import { listOwnedChurches } from '../src/sync/owner/listOwnedChurches'
import { registerChurch } from '../src/sync/registerChurch'
import { SyncError } from '../src/sync/SyncError'
import { memoryStore } from './helpers/memoryStore'

/**
 * A church's profile and slug: the owner names the church (name, city,
 * country), it gets a readable, unique slug, and its public page is read
 * by that slug, old ones included. Run with `bun test` from
 * churchhub-backend/.
 */
const ALICE: OwnerIdentity = { googleSub: 'sub-alice', email: 'alice@example.com' }
const BOB: OwnerIdentity = { googleSub: 'sub-bob', email: 'bob@example.com' }
const EMANUEL = { name: 'Biserica Emanuel', city: 'Arad', country: 'RO' }

async function ownedChurch(store = memoryStore(), owner = ALICE) {
  const { churchId } = await registerChurch(store, 'PC', owner)
  return { store, churchId }
}

async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure
  )
  expect(error).toBeInstanceOf(SyncError)
  return error as SyncError
}

test('slugify drops diacritics, lower-cases and joins words with one hyphen', () => {
  expect(slugify('Biserica Penticostală „Betel” Brașov')).toBe('biserica-penticostala-betel-brasov')
  expect(slugify('Țară  și   Șanț')).toBe('tara-si-sant')
  expect(slugify('Straße Øresund Łódź')).toBe('strasse-oresund-lodz')
  expect(slugify('  --Hello!!World--  ')).toBe('hello-world')
  expect(slugify('a'.repeat(30) + ' ' + 'b'.repeat(40))).toBe('a'.repeat(30))
})

test('a church slug is its name and city, without the city twice', () => {
  expect(churchSlug('Biserica Emanuel', 'Arad')).toBe('emanuel-arad')
  expect(churchSlug('Biserica Emanuel Arad', 'Arad')).toBe('emanuel-arad')
  expect(churchSlug('Betel', 'Târgu Mureș')).toBe('betel-targu-mures')
})

test('a church slug leaves out the words every church’s name has, with diacritics or without', () => {
  expect(churchSlug('Biserica Creștină Baptistă Emanuel', 'Arad')).toBe('emanuel-arad')
  expect(churchSlug('Biserica Crestina Baptista Emanuel', 'Arad')).toBe('emanuel-arad')
  expect(churchSlug('Biserică Penticostală Betel', 'Brașov')).toBe('betel-brasov')
  expect(churchSlug('Biserica Penticostala Betel', 'Brasov')).toBe('betel-brasov')
  expect(churchSlug('Biserica Adventistă Speranța', 'Iași')).toBe('speranta-iasi')
  expect(churchSlug('Biserica Adventista Speranta', 'Iasi')).toBe('speranta-iasi')
  // A name made only of them keeps them: something has to name the church.
  expect(churchSlug('Biserica Baptistă', 'Arad')).toBe('biserica-baptista-arad')
})

test('reserved and malformed slugs are refused', () => {
  for (const slug of ['song-key', 'live-translation', 'church-hub', 'sign-in']) {
    expect(() => checkSlug(slug)).toThrow('reserved')
  }
  for (const slug of ['admin', 'ab', 'Biserica-Mare', 'two--hyphens', '-lead', 'x'.repeat(61) + '-y']) {
    expect(() => checkSlug(slug)).toThrow()
  }
  expect(() => checkSlug('emanuel-arad')).not.toThrow()
})

test('the owner names the church and gets a slug derived from it', async () => {
  const { store, churchId } = await ownedChurch()
  const profile = await setChurchProfile(store, churchId, ALICE, EMANUEL)
  expect(profile).toMatchObject({ ...EMANUEL, slug: 'emanuel-arad', previousSlugs: [] })

  const page = await readPublicChurch(store, 'emanuel-arad')
  expect(page).toMatchObject({ ...EMANUEL, slug: 'emanuel-arad' })
  expect(page.churchMatch).toBe(await churchMatch(churchId))
  expect(JSON.stringify(page)).not.toContain(churchId)
  // The public page holds nothing private.
  expect(JSON.stringify(page)).not.toContain('alice')
  const [owned] = await listOwnedChurches(store, ALICE)
  expect(owned.profile?.slug).toBe('emanuel-arad')
})

test('a colliding name gets a numbered suffix; a one-word name the country', async () => {
  const store = memoryStore()
  const first = await ownedChurch(store)
  const second = await ownedChurch(store, BOB)
  await setChurchProfile(store, first.churchId, ALICE, EMANUEL)
  const taken = await setChurchProfile(store, second.churchId, BOB, EMANUEL)
  expect(taken.slug).toBe('emanuel-arad-2')

  const third = await ownedChurch(store)
  const oneWord = await setChurchProfile(store, third.churchId, ALICE, {
    name: 'Arad',
    city: 'Arad',
    country: 'RO',
  })
  expect(oneWord.slug).toBe('arad-ro')
})

test('a slug another church has is refused with a free suggestion', async () => {
  const store = memoryStore()
  const first = await ownedChurch(store)
  const second = await ownedChurch(store, BOB)
  await setChurchProfile(store, first.churchId, ALICE, EMANUEL)
  await setChurchProfile(store, second.churchId, BOB, { ...EMANUEL, name: 'Betel' })

  const error = await refusal(
    setChurchProfile(store, second.churchId, BOB, { ...EMANUEL, slug: 'emanuel-arad' })
  )
  expect(error.status).toBe(409)
  expect(error.code).toBe('slug_taken')
  expect(error.details.suggestion).toBe('emanuel-arad-2')
  // Bob's church keeps its slug, Alice's page is untouched.
  expect((await readPublicChurch(store, 'betel-arad')).churchMatch).toBe(await churchMatch(second.churchId))
  expect((await readPublicChurch(store, 'emanuel-arad')).churchMatch).toBe(await churchMatch(first.churchId))
})

test('a renamed church keeps its old slug leading to it, and can take it back', async () => {
  const { store, churchId } = await ownedChurch()
  await setChurchProfile(store, churchId, ALICE, EMANUEL)
  const renamed = await setChurchProfile(store, churchId, ALICE, { ...EMANUEL, slug: 'emanuel-din-arad' })
  expect(renamed.previousSlugs).toEqual(['emanuel-arad'])

  const viaOld = await readPublicChurch(store, 'emanuel-arad')
  expect(viaOld.slug).toBe('emanuel-din-arad')
  // Without a slug, the name changes and the slug stays.
  const sameSlug = await setChurchProfile(store, churchId, ALICE, { ...EMANUEL, name: 'Emanuel' })
  expect(sameSlug.slug).toBe('emanuel-din-arad')
  // Taking an old slug back needs no claim: it is still the church's.
  const back = await setChurchProfile(store, churchId, ALICE, { ...EMANUEL, slug: 'emanuel-arad' })
  expect(back.slug).toBe('emanuel-arad')
  expect(back.previousSlugs).toEqual(['emanuel-din-arad'])
})

test('old slugs past the last five are freed for other churches', async () => {
  const store = memoryStore()
  const { churchId } = await ownedChurch(store)
  for (let n = 1; n <= 7; n++) {
    await setChurchProfile(store, churchId, ALICE, { ...EMANUEL, slug: `emanuel-v${n}` })
  }
  const other = await ownedChurch(store, BOB)
  const freed = await setChurchProfile(store, other.churchId, BOB, { ...EMANUEL, slug: 'emanuel-v1' })
  expect(freed.slug).toBe('emanuel-v1')
  await refusal(
    setChurchProfile(store, other.churchId, BOB, { ...EMANUEL, slug: 'emanuel-v2' })
  )
})

test('only the owner names the church; a guest church can not have a page', async () => {
  const { store, churchId } = await ownedChurch()
  const notOwner = await refusal(setChurchProfile(store, churchId, BOB, EMANUEL))
  expect(notOwner.code).toBe('not_owner')

  const guest = await registerChurch(store, 'Guest PC')
  expect((await refusal(setChurchProfile(store, guest.churchId, ALICE, EMANUEL))).code).toBe('not_owner')
  // A refused attempt leaves no slug behind.
  expect((await refusal(readPublicChurch(store, 'emanuel-arad'))).status).toBe(404)
})

test('an unknown or malformed slug has no page', async () => {
  const store = memoryStore()
  for (const slug of ['nobody-here', '../sync-state', 'ADMIN']) {
    expect((await refusal(readPublicChurch(store, slug))).status).toBe(404)
  }
})
