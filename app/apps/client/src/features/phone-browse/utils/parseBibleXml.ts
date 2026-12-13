import { decodeHtmlEntities } from '@church-hub/song-formats'

import { BOOK_ORDER } from '../../../../../server/src/service/bible/types'

export interface BibleVerse {
  number: number
  text: string
}

export interface BibleChapter {
  number: number
  verses: BibleVerse[]
}

/** A book by its code (GEN…REV), its chapters in order. */
export interface BibleBook {
  code: string
  chapters: BibleChapter[]
}

const CODE_OF_BOOK = Object.fromEntries(
  Object.entries(BOOK_ORDER).map(([code, order]) => [order, code]),
)

/** `<tag number="n">body</tag>` elements, each as its number and body. */
function numbered(xml: string, tag: string): [number, string][] {
  const element = new RegExp(
    `<${tag}\\s+number\\s*=\\s*["'](\\d+)["'][^>]*>([\\s\\S]*?)</${tag}>`,
    'g',
  )
  return [...xml.matchAll(element)].map(([, number, body]) => [
    Number(number),
    body,
  ])
}

/**
 * A Holy-Bible-XML-Format Bible (`<book number>`, `<chapter number>`,
 * `<verse number>`), read for reading: its books in order, books numbered
 * 1–66 named by their codes.
 */
export function parseBibleXml(xml: string): BibleBook[] {
  return numbered(xml, 'book').flatMap(([number, book]) => {
    const code = CODE_OF_BOOK[number]
    if (!code) return []
    const chapters = numbered(book, 'chapter').map(([chapter, body]) => ({
      number: chapter,
      verses: numbered(body, 'verse').map(([verse, text]) => ({
        number: verse,
        text: decodeHtmlEntities(text).trim(),
      })),
    }))
    return [{ code, chapters }]
  })
}
