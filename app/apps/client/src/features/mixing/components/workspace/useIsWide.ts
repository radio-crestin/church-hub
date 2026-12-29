import { useMediaQuery } from '~/hooks/useMediaQuery'

/** Whether the panes fit around the faders; narrower, one covers them as a sheet. */
export const useIsWide = () => useMediaQuery('(min-width: 1024px)')
