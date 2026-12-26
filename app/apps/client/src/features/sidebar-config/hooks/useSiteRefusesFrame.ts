import { useQuery } from '@tanstack/react-query'

import { siteRefusesFrame } from '../service/siteRefusesFrame'

/** Whether the site at `url` refuses to be shown inside the phone app. */
export function useSiteRefusesFrame(url: string) {
  return useQuery({
    queryKey: ['site-refuses-frame', url],
    queryFn: () => siteRefusesFrame(url),
    // The page says it can't be reached, and offers to try again.
    retry: false,
    // A page left open never reloads its frame because of a new check.
    staleTime: Number.POSITIVE_INFINITY,
  })
}
