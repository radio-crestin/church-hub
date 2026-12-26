import { useQuery } from '@tanstack/react-query'

import { listMonitors, type ScreenMonitor } from '../utils/monitors'

/**
 * The monitors attached to this machine.
 *
 * Refetched when the window regains focus so plugging a projector in shows up in
 * the screen settings without restarting the app; empty outside the desktop app,
 * where there is nothing to place a window on. `checkEvery` (ms) also looks
 * while the window is not used: no platform tells the app when one comes or goes.
 */
export function useMonitors({ checkEvery }: { checkEvery?: number } = {}) {
  return useQuery<ScreenMonitor[]>({
    queryKey: ['monitors'],
    queryFn: listMonitors,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: checkEvery ?? false,
    refetchIntervalInBackground: true,
  })
}
