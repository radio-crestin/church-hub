import { keepPreviousData, useQuery } from '@tanstack/react-query'

import type { MixValue } from '~/features/mixing/types'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { AUTOMATIONS_QUERY_KEY } from '../constants'
import { previewMix } from '../service/previewMix'
import type { MixerRef } from '../types'

/** A slider dragged asks once it rests. */
const SETTLES_MS = 300

/** What these values would change on the mixer now; asked while it is connected. */
export function useMixPreview(
  mixer: MixerRef | null,
  values: MixValue[],
  connected: boolean,
) {
  const { debouncedValue: settled } = useDebouncedValue(values, SETTLES_MS)
  return useQuery({
    queryKey: [...AUTOMATIONS_QUERY_KEY, 'preview', mixer, settled],
    queryFn: () => previewMix(mixer, settled),
    enabled: connected && settled.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  })
}
