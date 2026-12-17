import { normalizeText } from './normalizeText'

export function sameText(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b)
}
