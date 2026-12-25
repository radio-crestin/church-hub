import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getSetting, upsertSetting } from '~/service/settings'
import { SHOW_SUNG_MARKS_SETTING } from '../../../../../server/src/service/schedules/sungMarksSetting'

/**
 * Whether each item of a presentation shows its "sung / read" circle. Off by
 * default; the marks themselves are kept either way. `handleServerMessage`
 * refreshes it when another device changes it.
 */
export function useShowSungMarks() {
  const queryClient = useQueryClient()
  const queryKey = ['settings', SHOW_SUNG_MARKS_SETTING]

  const query = useQuery({
    queryKey,
    queryFn: async () =>
      (await getSetting('app_settings', SHOW_SUNG_MARKS_SETTING))?.value ===
      'true',
  })

  const mutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const saved = await upsertSetting('app_settings', {
        key: SHOW_SUNG_MARKS_SETTING,
        value: String(enabled),
      })
      if (!saved) throw new Error('Failed to save the sung-marks setting')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })

  return { enabled: query.data ?? false, setEnabled: mutation.mutate }
}
