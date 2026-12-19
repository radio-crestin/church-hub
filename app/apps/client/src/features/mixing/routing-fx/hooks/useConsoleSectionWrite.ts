import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import type { ParamWrite } from '../../components/detail/paramWrite'
import { MIX_PARAMS_QUERY_KEY } from '../../constants'
import { useMixWriter } from '../../hooks/useMixWriter'
import type { MixParamInfo } from '../../types'

/**
 * Writes a parameter read with useConsoleSection(sections): shown at once in
 * that section's answer, then sent through useMixWriter (logged, read back,
 * undoable), whose `console` ping reads the section again.
 */
export function useConsoleSectionWrite(
  sections: readonly string[],
): ParamWrite {
  const queryClient = useQueryClient()
  const write = useMixWriter()
  const key = sections.join('\n')
  return useCallback<ParamWrite>(
    (info, value, end) => {
      queryClient.setQueryData<MixParamInfo[]>(
        [...MIX_PARAMS_QUERY_KEY, 'console', ...key.split('\n')],
        (list) =>
          list?.map((current) =>
            current.address === info.address ? { ...current, value } : current,
          ),
      )
      write({ target: info.target, param: info.param, value }, end)
    },
    [key, queryClient, write],
  )
}
