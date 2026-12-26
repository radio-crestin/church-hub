import {
  changePresentationRow,
  readPresentationRow,
} from './state/presentationRow'
import type { TextStyleRange } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('highlights')

/**
 * Parses slide highlights from JSON string
 */
export function parseSlideHighlights(json: string | null): TextStyleRange[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/**
 * Gets current slide highlights
 */
export function getSlideHighlights(): TextStyleRange[] {
  try {
    return parseSlideHighlights(readPresentationRow()?.slideHighlights ?? null)
  } catch (error) {
    logger.error(`Failed to get slide highlights: ${error}`)
    return []
  }
}

/**
 * Adds a highlight to the current slide
 */
export function addSlideHighlight(range: TextStyleRange): TextStyleRange[] {
  try {
    logger.debug(`Adding slide highlight: ${range.id}`)

    const current = getSlideHighlights()

    // Add new highlight
    const updated = [...current, range]
    const json = JSON.stringify(updated)

    changePresentationRow({ slideHighlights: json })

    logger.info(`Added highlight ${range.id}, total: ${updated.length}`)
    return updated
  } catch (error) {
    logger.error(`Failed to add slide highlight: ${error}`)
    return getSlideHighlights()
  }
}

/**
 * Removes a highlight by ID
 */
export function removeSlideHighlight(id: string): TextStyleRange[] {
  try {
    logger.debug(`Removing slide highlight: ${id}`)

    const current = getSlideHighlights()

    // Filter out the highlight
    const updated = current.filter((h) => h.id !== id)

    if (updated.length === current.length) {
      logger.warning(`Highlight not found: ${id}`)
      return current
    }

    const json = updated.length > 0 ? JSON.stringify(updated) : null

    changePresentationRow({ slideHighlights: json })

    logger.info(`Removed highlight ${id}, remaining: ${updated.length}`)
    return updated
  } catch (error) {
    logger.error(`Failed to remove slide highlight: ${error}`)
    return getSlideHighlights()
  }
}

/**
 * Clears all slide highlights
 */
export function clearSlideHighlights(): void {
  try {
    logger.debug('Clearing all slide highlights')

    changePresentationRow({ slideHighlights: null })

    logger.info('Cleared all highlights')
  } catch (error) {
    logger.error(`Failed to clear slide highlights: ${error}`)
  }
}

/**
 * Replaces every highlight on the current slide in one write.
 *
 * Used when a saved set is poured back onto the screen - restoring one range
 * at a time would broadcast a half-drawn slide to every connected screen.
 */
export function setSlideHighlights(ranges: TextStyleRange[]): TextStyleRange[] {
  try {
    logger.debug(`Setting ${ranges.length} slide highlights`)

    const json = ranges.length > 0 ? JSON.stringify(ranges) : null

    changePresentationRow({ slideHighlights: json })

    logger.info(`Set ${ranges.length} highlights`)
    return ranges
  } catch (error) {
    logger.error(`Failed to set slide highlights: ${error}`)
    return getSlideHighlights()
  }
}
