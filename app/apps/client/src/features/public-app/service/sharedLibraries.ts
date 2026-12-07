import { memberRequest } from './memberRequest'

/** A shared song library, as a Church Hub super admin sees it. */
export interface SharedLibrary {
  sourceId: string
  name: string
  publisher: string | null
  /** In the public catalog; false: reached by its link only. */
  listed: boolean
  songCount: number
  /** Its last publish, ISO 8601. */
  updatedAt: string | null
  /** Null: Church Hub's own library. */
  churchId: string | null
  churchName: string | null
}

export interface SharedLibrariesPage {
  libraries: SharedLibrary[]
  nextCursor: string | null
}

/** Every shared library on the service, a page at a time (super admins only). */
export function fetchSharedLibraries(
  ticket: string,
  cursor: string | null,
): Promise<SharedLibrariesPage> {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : ''
  return memberRequest(ticket, `/libraries${query}`)
}
