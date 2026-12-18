import { MixingInputError } from '../console/mixingErrors'

/** The moment a note is about: `at` (unix ms), else `date` (ISO), else now. */
export function noteMoment(
  at: number | undefined,
  date: string | undefined,
): number {
  if (at !== undefined) return at
  if (date === undefined) return Date.now()
  const parsed = Date.parse(date)
  if (Number.isNaN(parsed))
    throw new MixingInputError(`"${date}" is not a date-time`)
  return parsed
}
