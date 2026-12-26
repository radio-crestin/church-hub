import { createExactMatcher } from './discovery'
import { fillContentHashesInTurns } from './source-link/fillContentHashes'
import type { DiscoveryCandidateInput, DiscoveryMatchResult } from './types'
import type { HeavyJob } from '../heavy-work/types'

/** Which of the songs the library has already, compared with all of it. */
export const exactMatchJob: HeavyJob<
  DiscoveryCandidateInput[],
  DiscoveryMatchResult[]
> = async (candidates, work) => {
  await fillContentHashesInTurns(work.write)
  return [...createExactMatcher().match(candidates).values()]
}
