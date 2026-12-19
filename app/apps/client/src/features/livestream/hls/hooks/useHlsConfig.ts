import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { getHlsConfig, saveHlsConfig, testHlsStorage } from '../service/hlsApi'

export const HLS_CONFIG_KEY = ['livestream', 'hls', 'config'] as const

export const hlsConfigQuery = () =>
  queryOptions({ queryKey: HLS_CONFIG_KEY, queryFn: getHlsConfig })

/** The HLS & S3 settings, saving them and testing a bucket. */
export function useHlsConfig() {
  const queryClient = useQueryClient()
  const query = useQuery(hlsConfigQuery())
  const save = useMutation({
    mutationFn: saveHlsConfig,
    onSuccess: (config) => queryClient.setQueryData(HLS_CONFIG_KEY, config),
  })
  const test = useMutation({ mutationFn: testHlsStorage })
  return { config: query.data, isLoading: query.isLoading, save, test }
}
