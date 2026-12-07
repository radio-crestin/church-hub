import { requireOwner } from '../sync/owner/requireOwner'
import type { OwnerIdentity } from '../sync/owner/OwnerIdentity'
import type { SyncStore } from '../sync/state/ChurchState'
import { readChurch } from '../sync/state/readChurch'
import { updateChurch } from '../sync/state/updateChurch'
import { SyncError } from '../sync/SyncError'
import { checkSlug } from './checkSlug'
import type { ChurchProfile, ChurchProfileInput } from './ChurchProfile'
import { claimSlug, releaseSlug, slugOwner } from './claimSlug'
import { writePublicChurch } from './publicChurch'
import { slugCandidates } from './slugCandidates'
import { churchSlug } from './slugify'

/** Old slugs a church keeps leading to it; older ones are freed. */
const MAX_PREVIOUS_SLUGS = 5

/** The first free slug for the church, claimed. */
async function claimFreeSlug(
  store: SyncStore,
  churchId: string,
  input: ChurchProfileInput
): Promise<string> {
  for (const slug of slugCandidates(churchSlug(input.name, input.city), input.country)) {
    if ((await claimSlug(store, slug, churchId)) !== 'taken') return slug
  }
  throw new SyncError(503, 'busy', 'No free address found, try again')
}

/** A free slug to offer when the one asked for is taken (not claimed). */
async function suggestSlug(
  store: SyncStore,
  churchId: string,
  wanted: string,
  country: string
): Promise<string | null> {
  for (const slug of slugCandidates(wanted, country)) {
    const owner = await slugOwner(store, slug)
    if (owner === null || owner === churchId) return slug
  }
  return null
}

/** The slug the church will have, claimed when it is new to it. */
async function chooseSlug(
  store: SyncStore,
  churchId: string,
  input: ChurchProfileInput,
  current: ChurchProfile | null
): Promise<{ slug: string; claimed: boolean }> {
  if (!input.slug) {
    if (current) return { slug: current.slug, claimed: false }
    return { slug: await claimFreeSlug(store, churchId, input), claimed: true }
  }
  checkSlug(input.slug)
  const claim = await claimSlug(store, input.slug, churchId)
  if (claim === 'taken') {
    throw new SyncError(409, 'slug_taken', 'Another church has this address', {
      suggestion: await suggestSlug(store, churchId, input.slug, input.country),
    })
  }
  return { slug: input.slug, claimed: claim === 'claimed' }
}

/** The slugs kept leading to the church after a change, newest first. */
function keptSlugs(previous: ChurchProfile | null, slug: string): string[] {
  if (!previous) return []
  const older = [previous.slug, ...previous.previousSlugs]
  return [...new Set(older)].filter((old) => old !== slug)
}

/**
 * Names the owner's church (name, city, country) and gives it a slug: the
 * one asked for when it is free (409 slug_taken with a suggestion when
 * not), else the current one, else one derived from the name and city
 * ("biserica-emanuel-arad", a suffix on a collision). An old slug keeps
 * leading to the church; the public page is rewritten.
 */
export async function setChurchProfile(
  store: SyncStore,
  churchId: string,
  owner: OwnerIdentity,
  input: ChurchProfileInput
): Promise<ChurchProfile> {
  const church = await readChurch(store, churchId)
  if (!church) throw new SyncError(404, 'not_found', 'No such church')
  requireOwner(church.state, owner)

  const { slug, claimed } = await chooseSlug(
    store,
    churchId,
    input,
    church.state.profile ?? null
  )
  let freed: string[] = []
  const saved = await updateChurch(
    store,
    churchId,
    async (state) => {
      requireOwner(state, owner)
      const kept = keptSlugs(state.profile ?? null, slug)
      freed = kept.slice(MAX_PREVIOUS_SLUGS)
      const profile: ChurchProfile = {
        name: input.name,
        city: input.city,
        country: input.country,
        slug,
        previousSlugs: kept.slice(0, MAX_PREVIOUS_SLUGS),
        updatedAt: Date.now(),
      }
      return { next: { ...state, profile }, result: profile }
    },
    church
  ).catch(async (error: unknown) => {
    if (claimed) await releaseSlug(store, slug)
    throw error
  })
  const profile = saved.result as ChurchProfile
  await Promise.all(freed.map((old) => releaseSlug(store, old)))
  await writePublicChurch(store, churchId, profile)
  return profile
}
