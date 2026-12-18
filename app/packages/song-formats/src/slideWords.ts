import { decodeHtmlEntities } from './decodeHtmlEntities'
import { removeHtmlTags } from './removeHtmlTags'

/**
 * A slide's lines, each as its words, in the order chords count them: a
 * chord's `wordIndex` counts the words before it, each line break taking one
 * position too. Every screen, the chord editor and the shared song page read
 * words here, so a chord lands on the same word everywhere.
 */
export function slideWords(html: string): string[][] {
  const text = decodeHtmlEntities(
    removeHtmlTags(
      html
        .replace(/<\/(p|div|h[1-6])>\s*<(p|div|h[1-6])[^>]*>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n'),
    ),
  ).trim()
  if (!text) return []
  return text.split('\n').map((line) => line.split(/\s+/).filter(Boolean))
}
