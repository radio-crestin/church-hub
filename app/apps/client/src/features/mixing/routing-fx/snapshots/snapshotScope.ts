/**
 * What loading a slot recalls, from its scope (one + recalled, - kept safe,
 * per section): everything, or how many sections it keeps as they are.
 * Null when the console doesn't say.
 */
export function keptSections(scope: string): number | null {
  if (!/^[+-]+$/.test(scope)) return null
  return [...scope].filter((mark) => mark === '-').length
}
