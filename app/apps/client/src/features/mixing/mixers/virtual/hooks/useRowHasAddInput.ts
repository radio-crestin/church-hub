import { useMediaQuery } from '~/hooks/useMediaQuery'

/** Whether a virtual mixer's own row has room for Add input; on a tablet or a phone it is in the More menu, and the profile's name is whole. */
export const useRowHasAddInput = (): boolean =>
  useMediaQuery('(min-width: 1280px)')
