import { fetchWithRetry } from '../fetchWithRetry'

/** One song as cantaricrestine.ro's API returns it. */
export interface SiteSong {
  id: string
  denumire: string
  /** Its number in the book, when it has one. */
  numar: string | null
  /** Lyrics as plain text, stanzas separated by blank lines. */
  descriere: string | null
  /** The song's PowerPoint file: ".../cantari/ld/Marire Tie Isuse.ppt". */
  url_fisier: string | null
  categoria_simbol: string
  categoria: string
}

interface SitePage {
  paginatie: { total_rezultate: number | string; total_pagini: number | string }
  rezultate: Record<string, SiteSong> | SiteSong[]
}

/** The most songs the API gives at once: the whole site is then 7 requests. */
const PAGE_SIZE = 5_000
/** Between two pages, so the site never gets them all at once. */
const PAUSE_MS = 2_000
const TIMEOUT_MS = 120_000

async function readPage(api: string, page: number): Promise<SitePage> {
  const url = new URL(api)
  url.searchParams.set('token', 'church-hub')
  url.searchParams.set('limita', String(PAGE_SIZE))
  url.searchParams.set('pagina', String(page))
  const response = await fetchWithRetry(url.toString(), TIMEOUT_MS)
  if (!response.ok) throw new Error(`Page ${page}: ${response.status}`)
  const body = (await response.json()) as SitePage
  if (!body.paginatie || !body.rezultate) {
    throw new Error(`Page ${page}: not a page of songs`)
  }
  return body
}

/**
 * Every song on cantaricrestine.ro, a page at a time. Throws unless it read
 * exactly as many as the site says it has: part of the site is never taken
 * for all of it.
 */
export async function readSiteSongs(api: string): Promise<SiteSong[]> {
  const byId = new Map<string, SiteSong>()
  const first = await readPage(api, 1)
  const pages = Number(first.paginatie.total_pagini)
  const total = Number(first.paginatie.total_rezultate)
  for (let page = 1; page <= pages; page++) {
    if (page > 1) await Bun.sleep(PAUSE_MS)
    const { rezultate } = page === 1 ? first : await readPage(api, page)
    for (const song of Object.values(rezultate)) byId.set(song.id, song)
  }
  if (byId.size !== total) {
    throw new Error(`Read ${byId.size} songs, but the site has ${total}`)
  }
  return [...byId.values()]
}
