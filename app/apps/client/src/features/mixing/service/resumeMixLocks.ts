import { mixingRequest } from './mixingRequest'

/** Gives parameters back to automation: some by key, or all of them. */
export function resumeMixLocks(keys: string[] | 'all'): Promise<unknown> {
  return mixingRequest(
    'locks/resume',
    keys === 'all' ? { all: true } : { keys },
  )
}
