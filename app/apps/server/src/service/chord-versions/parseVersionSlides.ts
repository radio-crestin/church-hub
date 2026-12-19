import type { ChordVersionSlide } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('chord-versions')

/** A version's stored slides; empty when the JSON is unreadable. */
export function parseVersionSlides(json: string): ChordVersionSlide[] {
  try {
    const slides = JSON.parse(json)
    return Array.isArray(slides) ? slides : []
  } catch (error) {
    logger.error(`Unreadable chord version slides: ${error}`)
    return []
  }
}
