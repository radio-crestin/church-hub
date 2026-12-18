import { findBand } from './findBand'
import { listBands } from './listBands'
import type { Band } from './types'
import { MixingInputError } from '../console/mixingErrors'

export function requireBand(bandId: string): Band {
  const band = findBand(bandId)
  if (band) return band
  const known =
    listBands()
      .map((b) => b.id)
      .join(', ') || '(none)'
  throw new MixingInputError(
    `Band "${bandId}" not found. Known bands: ${known}`,
  )
}
