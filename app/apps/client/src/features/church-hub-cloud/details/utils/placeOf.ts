import { countryName } from '~/features/public-app/utils/countryName'

/** "Arad, Romania": the city and the country's name in the reader's language, whichever are known. */
export function placeOf(
  city: string | null,
  country: string | null,
  language: string,
): string {
  return [city, country && countryName(country, language)]
    .filter(Boolean)
    .join(', ')
}
