import type { SiteSong } from './readSiteSongs'
import { SITE_COLLECTIONS } from './siteCollections'

const ORDER = new Map(
  Object.keys(SITE_COLLECTIONS).map((symbol, index) => [symbol, index]),
)

const place = (song: SiteSong) => ORDER.get(song.categoria_simbol) ?? ORDER.size

/** Book by book in number order, then the themes and the rest by title. */
export function compareSiteSongs(a: SiteSong, b: SiteSong): number {
  return (
    place(a) - place(b) ||
    a.categoria_simbol.localeCompare(b.categoria_simbol) ||
    (Number(a.numar) || Number.MAX_SAFE_INTEGER) -
      (Number(b.numar) || Number.MAX_SAFE_INTEGER) ||
    a.denumire.localeCompare(b.denumire, 'ro') ||
    Number(a.id) - Number(b.id)
  )
}
