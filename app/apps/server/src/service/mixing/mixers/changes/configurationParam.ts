const PREFIX = 'configuration/'

/** What a mixer's saved configuration is logged under: the whole of it, as JSON. */
export const configurationParam = (id: number): string => `${PREFIX}${id}`

/** The configuration a logged param is about; null: another setting of the mixer. */
export const configurationOf = (param: string): number | null =>
  param.startsWith(PREFIX) ? Number(param.slice(PREFIX.length)) : null
