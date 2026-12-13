import { useQuery } from '@tanstack/react-query'

import { findNativeInstaller } from '../service/findNativeInstaller'

/** This computer's desktop installer; undefined until known. */
export function useNativeInstaller() {
  return useQuery({
    queryKey: ['native-installer'],
    queryFn: findNativeInstaller,
    staleTime: Number.POSITIVE_INFINITY,
  }).data
}
