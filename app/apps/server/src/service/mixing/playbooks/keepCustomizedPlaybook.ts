import { builtinPlaybook } from './builtinPlaybook'
import { getPlaybook } from './getPlaybook'
import { playbookHash } from './playbookHash'
import { readStoredPlaybook } from './readStoredPlaybooks'
import type { PlaybookDetail } from './types'
import { upsertStoredPlaybook } from './upsertStoredPlaybook'
import { MixingInputError } from '../console/mixingErrors'

/** The user keeps their customized copy after the built-in changed: it stops being flagged. */
export function keepCustomizedPlaybook(id: string): PlaybookDetail {
  const builtin = builtinPlaybook(id)
  const stored = readStoredPlaybook(id)
  if (!builtin || !stored) {
    throw new MixingInputError(`"${id}" is not a customized built-in`)
  }
  upsertStoredPlaybook({ ...stored, builtinBase: playbookHash(builtin) })
  return getPlaybook(id)
}
