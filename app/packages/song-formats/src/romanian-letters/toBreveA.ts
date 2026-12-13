/**
 * Romanian's ă in place of the ã that old Romanian texts carry (a legacy
 * encoding's ă read as ã). Only for Romanian text: Portuguese's ã is right.
 */
export function toBreveA(text: string): string {
  return text.replaceAll('ã', 'ă').replaceAll('Ã', 'Ă')
}
