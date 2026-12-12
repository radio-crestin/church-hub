import { useQuery } from '@tanstack/react-query'

import { normalizeForSearch } from '~/utils/normalizeForSearch'
import {
  type ChurchBinding,
  listChurchBindings,
} from '../service/churchBinding'
import { fetchMemberChurches, type MemberChurch } from '../service/webSignIn'

/** A church the church menu offers: one of the account's, or one this browser keeps. */
export interface SwitcherChurch {
  churchId: string
  name: string
  slug: string | null
  city: string | null
  /** This browser keeps a device of it: it opens at once. */
  kept: boolean
}

const fromBinding = (binding: ChurchBinding): SwitcherChurch => ({
  churchId: binding.churchId,
  name: binding.churchName ?? '',
  slug: binding.slug ?? null,
  city: null,
  kept: true,
})

const fromMember = (
  church: MemberChurch,
  kept: Set<string>,
): SwitcherChurch => ({
  churchId: church.churchId,
  name: church.name,
  slug: church.slug,
  city: church.city,
  kept: kept.has(church.churchId),
})

/**
 * The churches to switch between: the account's (a super admin's: every
 * church, searched on the backend) when this browser is signed in on the
 * web app, and the ones it keeps either way. `email` null: signed out,
 * only the kept ones. One query for the church menu, the sidebar's Admin
 * and the admin page (its key, `church-switcher`, is reset on sign-out).
 */
export function useSwitcherChurches(query: string, enabled: boolean) {
  const remote = useQuery({
    queryKey: ['church-switcher', query],
    queryFn: () => fetchMemberChurches({ query }),
    enabled,
    retry: false,
    staleTime: 60_000,
  })
  const bindings = listChurchBindings()
  const keptIds = new Set(bindings.map((binding) => binding.churchId))
  const account = remote.data?.churches.map((c) => fromMember(c, keptIds)) ?? []
  const listed = new Set(account.map((church) => church.churchId))
  const wanted = normalizeForSearch(query.trim())
  const churches = [
    ...account,
    ...bindings.filter((b) => !listed.has(b.churchId)).map(fromBinding),
  ].filter(
    (church) =>
      remote.data?.superAdmin ||
      normalizeForSearch(`${church.name} ${church.city ?? ''}`).includes(
        wanted,
      ),
  )
  return {
    churches,
    email: remote.data?.email ?? null,
    superAdmin: remote.data?.superAdmin ?? false,
    /** The backend answered (signed in or out): `email` and `superAdmin` are known. */
    answered: remote.data !== undefined || remote.isError,
    adminPanelUrl: remote.data?.adminPanelUrl ?? null,
    loading: remote.isLoading,
    failed: remote.isError && remote.error.message !== 'no_session',
  }
}
