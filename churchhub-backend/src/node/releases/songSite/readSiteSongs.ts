import { setTimeout as sleep } from 'node:timers/promises'
import { fetchWithin } from '../fetchWithin'
import { readWithin } from '../readWithin'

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

/** The most songs the API gives at once: the whole site is 64 pages. */
const PAGE_SIZE = 500
const MAX_PAGES = 200
/** A page is under 1 MB. */
const MAX_PAGE_BYTES = 4 * 1024 * 1024
/** All the pages together: the site is about 42 MB, and much more wouldn't fit in this process. */
const MAX_BYTES = 64 * 1024 * 1024
/** The whole site takes about 3 minutes. Past this it waits for later: a new version waits behind it. */
const MAX_MS = 10 * 60 * 1000
/** Between two pages, so the site never gets them all at once. */
const PAUSE_MS = 2_000
const TIMEOUT_MS = 120_000
/** A page that fails is asked for again after these; then the whole build waits for later. */
const RETRY_DELAYS_MS = [5_000, 30_000]

/** What is left of one reading of the site. */
interface Budget {
  bytes: number
  end: AbortSignal
}

async function askPage(api: string, page: number, budget: Budget): Promise<SitePage> {
  const url = new URL(api)
  url.searchParams.set('token', 'church-hub')
  url.searchParams.set('limita', String(PAGE_SIZE))
  url.searchParams.set('pagina', String(page))
  const signal = AbortSignal.any([budget.end, AbortSignal.timeout(TIMEOUT_MS)])
  const response = await fetchWithin(url.href, { signal })
  if (!response.ok) throw new Error(`page ${page}: HTTP ${response.status}`)
  const bytes = await readWithin(response, Math.min(MAX_PAGE_BYTES, budget.bytes))
  budget.bytes -= bytes.byteLength
  const body = JSON.parse(new TextDecoder().decode(bytes)) as SitePage
  if (!body.paginatie || !body.rezultate) throw new Error(`page ${page} is not a page of songs`)
  return body
}

async function readPage(api: string, page: number, budget: Budget): Promise<SitePage> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await askPage(api, page, budget)
    } catch (error) {
      console.warn(`[releases] cantaricrestine.ro, asked again: ${(error as Error).message}`)
      await sleep(delay, undefined, { signal: budget.end })
    }
  }
  return askPage(api, page, budget)
}

/**
 * Every song on cantaricrestine.ro, a page at a time. Throws unless it read
 * exactly as many as the site says it has: part of the site is never taken
 * for all of it. What it answers is bounded, in pages, size and time.
 */
export async function readSiteSongs(api: string): Promise<SiteSong[]> {
  const byId = new Map<string, SiteSong>()
  const budget = { bytes: MAX_BYTES, end: AbortSignal.timeout(MAX_MS) }
  const first = await readPage(api, 1, budget)
  const pages = Number(first.paginatie.total_pagini)
  const total = Number(first.paginatie.total_rezultate)
  if (!(pages <= MAX_PAGES)) throw new Error(`the site says it has ${pages} pages`)
  for (let page = 1; page <= pages; page++) {
    if (page > 1) await sleep(PAUSE_MS, undefined, { signal: budget.end })
    const { rezultate } = page === 1 ? first : await readPage(api, page, budget)
    for (const song of Object.values(rezultate)) byId.set(song.id, song)
  }
  if (byId.size !== total) {
    throw new Error(`read ${byId.size} songs, but the site has ${total}`)
  }
  return [...byId.values()]
}
