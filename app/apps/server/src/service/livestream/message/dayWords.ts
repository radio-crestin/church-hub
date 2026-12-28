const DAYS_RO = [
  'Duminica',
  'Luni',
  'Marti',
  'Miercuri',
  'Joi',
  'Vineri',
  'Sambata',
]

/** The day in Romanian; Sunday says which of its two services it is. */
export function dayWords(now: Date): string {
  const day = DAYS_RO[now.getDay()] as string
  if (now.getDay() !== 0) return day
  return `${day} ${now.getHours() < 12 ? 'dimineata' : 'seara'}`
}
