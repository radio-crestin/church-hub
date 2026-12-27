/** Names in a row as the language writes them: "A, B and C"; "A or B" for a choice. */
export const joinNames = (
  names: string[],
  language: string,
  type: 'conjunction' | 'disjunction' = 'conjunction',
) => new Intl.ListFormat(language, { type }).format(names)
