/** "11.0 m" ("11,0 m" in Romanian): a length for labels, to the decimetre. */
export const formatMetres = (metres: number, language: string) =>
  `${formatDecimetres(metres, language)} m`

/** A length to the decimetre, in the language's decimal separator. */
export const formatDecimetres = (metres: number, language: string) =>
  new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(metres)
