import { SERIAL } from './calibrationPatterns'

/** The serial number a file states ("SERNO: 7023456"): the first candidate with a digit in it. */
export function findSerial(text: string): string | null {
  for (const [, serial = ''] of text.matchAll(SERIAL)) {
    if (/\d/.test(serial)) return serial
  }
  return null
}
