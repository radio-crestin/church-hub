import { useQuery } from '@tanstack/react-query'

import { fetchConsoleSnapshots } from './consoleSnapshotsService'
import { MIXING_QUERY_KEY } from '../../constants'

export const CONSOLE_SNAPSHOTS_QUERY_KEY = [
  ...MIXING_QUERY_KEY,
  'console-snapshots',
] as const

/** The console's 64 snapshot slots while the section is open; read on opening, never polled. */
export function useConsoleSnapshots() {
  return useQuery({
    queryKey: CONSOLE_SNAPSHOTS_QUERY_KEY,
    queryFn: fetchConsoleSnapshots,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  })
}
