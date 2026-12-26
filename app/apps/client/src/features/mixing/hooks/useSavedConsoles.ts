import { useQuery } from '@tanstack/react-query'

import { SAVED_CONSOLES_QUERY_KEY } from '../constants'
import { fetchSavedConsoles } from '../service/fetchSavedConsoles'

/** The consoles this computer knows (Settings › Mixing › Devices), kept fresh by the `mixing_changed` ping. */
export function useSavedConsoles() {
  return useQuery({
    queryKey: SAVED_CONSOLES_QUERY_KEY,
    queryFn: fetchSavedConsoles,
  })
}
