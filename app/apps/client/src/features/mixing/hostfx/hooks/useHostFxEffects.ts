import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { planText } from '../../utils/planText'
import { hostFxKey } from '../constants'
import type { EffectsCatalog } from '../types'
import { effectInLanguage } from '../utils/effectInLanguage'

/**
 * The built-in effects and this computer's installed plug-ins found by the
 * last scan (listing never scans), in the person's language: the server
 * answers in English, for agents. Fetched only while `enabled`.
 */
export function useHostFxEffects(enabled = true) {
  const { t } = useTranslation(['mixing', 'hostFxCatalog'])
  const select = useCallback(
    (catalog: EffectsCatalog): EffectsCatalog => ({
      effects: catalog.effects.map((effect) => effectInLanguage(effect, t)),
      installed: {
        plugins: catalog.installed.plugins,
        note: catalog.installed.said
          ? planText(catalog.installed.said, t)
          : catalog.installed.note,
      },
    }),
    [t],
  )
  return useQuery({
    queryKey: hostFxKey('effects'),
    queryFn: () => callMixingTool<EffectsCatalog>('host_fx_effects'),
    select,
    enabled,
  })
}
