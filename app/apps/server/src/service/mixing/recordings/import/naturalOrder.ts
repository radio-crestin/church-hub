/** "Track 2" before "Track 10". */
export const naturalOrder = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
}).compare
