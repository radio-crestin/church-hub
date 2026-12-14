import { useMutation } from '@tanstack/react-query'

import { discoverConsoles } from '../service/discoverConsoles'

/** Looks for consoles on the network when asked (it listens for 1.5 s). */
export function useDiscoverConsoles() {
  return useMutation({ mutationFn: discoverConsoles })
}
