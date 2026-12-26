/** Where the site files a song: in one of its books, or under a theme. */
export interface SiteCollection {
  kind: 'book' | 'theme'
  /** The name the site shows (its API drops the diacritics, and two books share one). */
  name: string
}

const book = (name: string): SiteCollection => ({ kind: 'book', name })
const theme = (name: string): SiteCollection => ({ kind: 'theme', name })

/**
 * cantaricrestine.ro's books and themes by the symbol its API gives them, in
 * the order the archive lists them. Its "Diverse" (`d`), a song in no book
 * and on no theme, is left out: such a song gets neither.
 */
export const SITE_COLLECTIONS: Record<string, SiteCollection> = {
  ld: book('Laudele Domnului'),
  pdc: book('Pe drumul credinței'),
  cn: book('Cântările Evangheliei (Cartea neagră)'),
  cr: book('Cântările Evangheliei (Cartea roșie)'),
  ca: book('Cântările Evangheliei (Cartea albastră)'),
  ic: book('Imnuri Creștine (AZSMR)'),
  ic2: book('Imnuri Creștine'),
  ib: book('Imnurile Bucuriei'),
  ih: book('Imnurile Harului'),
  cb: book('Cântecele Bucuriei'),
  cc: book('Carte de cântări'),
  lpd: book('Lăudați pe Domnul'),
  lpdag: book('Lăudați pe Domnul (Al. Groza)'),
  co: theme('Colinde'),
  p: theme('Paști'),
  an: theme('An Nou'),
  ci: theme('Cina'),
  nu: theme('Nuntă'),
  c: theme('Copii'),
  t: theme('Tineret'),
}

/** The site's symbol for a song in no book and on no theme. */
export const NO_COLLECTION = 'd'
