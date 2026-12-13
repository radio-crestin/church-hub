const COMMA_BELOW: Record<string, string> = {
  ş: 'ș',
  ţ: 'ț',
  Ş: 'Ș',
  Ţ: 'Ț',
}

/**
 * Romanian's ș and ț in place of the cedilla look-alikes (ş ţ) that legacy
 * keyboards and encodings left in old texts.
 */
export function toCommaBelow(text: string): string {
  return text.replace(/[şţŞŢ]/g, (cedilla) => COMMA_BELOW[cedilla] ?? cedilla)
}
