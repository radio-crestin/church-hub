import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getSetting, upsertSetting } from '~/service/settings'

/**
 * An app setting that is on or off, for the whole church; off until someone
 * turns it on. `handleServerMessage` refreshes it when another device changes it.
 */
export function useAppSettingSwitch(key: string) {
  const queryClient = useQueryClient()
  const queryKey = ['settings', key]

  const query = useQuery({
    queryKey,
    queryFn: async () =>
      (await getSetting('app_settings', key))?.value === 'true',
  })

  const mutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const saved = await upsertSetting('app_settings', {
        key,
        value: String(enabled),
      })
      if (!saved) throw new Error(`Failed to save the setting ${key}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })

  return { enabled: query.data ?? false, setEnabled: mutation.mutate }
}
