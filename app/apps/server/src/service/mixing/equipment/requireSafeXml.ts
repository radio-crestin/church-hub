import { MixingInputError } from '../console/mixingErrors'

/** Spreadsheet XML with a DOCTYPE or ENTITY declaration is refused (no entity expansion tricks). */
export function requireSafeXml(xml: string): string {
  if (xml.slice(0, 4096).includes('<!DOCTYPE') || xml.includes('<!ENTITY')) {
    throw new MixingInputError(
      'Spreadsheet XML with a DOCTYPE or ENTITY declaration is not accepted',
    )
  }
  return xml
}
