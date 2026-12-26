import { createLogger } from '../../../utils/logger'
import { InvalidRequestError } from '../../heavy-work/InvalidRequestError'
import { parseHolyBibleXml } from '../import-holy-bible-xml'
import { parseOsisXml } from '../import-osis'
import type { ParsedBible } from '../types'

const logger = createLogger('bible:import')

const FORMATS = { osis: 'OSIS', 'holy-bible-xml': 'Holy-Bible-XML' } as const

/** Which of the two formats an XML Bible is in, by its first elements. */
function detectBibleFormat(xml: string): keyof typeof FORMATS | null {
  const start = xml.substring(0, 2000).toLowerCase()
  if (['<osis', 'osisidwork', 'osisrefwork'].some((s) => start.includes(s))) {
    return 'osis'
  }
  const bible = start.includes('<bible')
  if (bible && ['translation=', '<testament'].some((s) => start.includes(s))) {
    return 'holy-bible-xml'
  }
  return null
}

/**
 * Parses a Bible's XML (OSIS or Holy-Bible-XML-Format), in the Bible's
 * `language` (its book names, its letters).
 */
export function parseBibleXml(xml: string, language?: string): ParsedBible {
  const format = detectBibleFormat(xml)
  if (!format) {
    throw new InvalidRequestError(
      'Unable to detect Bible format. Supported formats: OSIS XML, Holy-Bible-XML-Format',
    )
  }
  const parsed =
    format === 'osis' ? parseOsisXml(xml) : parseHolyBibleXml(xml, language)
  if (parsed.books.length === 0) {
    throw new InvalidRequestError(
      `No books found in the ${FORMATS[format]} XML content`,
    )
  }
  logger.info(`Parsed ${parsed.books.length} books (${FORMATS[format]})`)
  return parsed
}
