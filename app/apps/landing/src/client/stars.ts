import { cachedFetch } from './cachedFetch'
import { fill } from '../i18n/fill'
import { fetchStars } from '../release/fetchStars'

/** The GitHub buttons show the star count once GitHub answers; else nothing. */
export async function showStars(template: string) {
  const stars = await cachedFetch<number | null>(
    'church-hub-landing-stars',
    fetchStars,
    null,
  )
  if (stars === null) return
  const count = new Intl.NumberFormat(document.documentElement.lang, {
    notation: 'compact',
  }).format(stars)
  for (const badge of document.querySelectorAll<HTMLElement>('[data-stars]')) {
    const visible = badge.querySelector('[data-stars-count]')
    const spoken = badge.querySelector('[data-stars-label]')
    if (visible) visible.textContent = count
    if (spoken) spoken.textContent = fill(template, { count: stars })
    badge.hidden = false
  }
}
