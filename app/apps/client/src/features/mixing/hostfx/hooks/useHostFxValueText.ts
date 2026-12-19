import { useTranslation } from 'react-i18next'

import { useHostFxEffects } from './useHostFxEffects'
import type { MixParamValue, MixValue } from '../../types'
import type { ChainEffect, EffectInfo } from '../types'
import { paramValueText } from '../utils/paramValueText'

export interface HostFxValueText {
  param: string
  value: string
}

/**
 * Names Host FX values in the person's language: the parameter ("Effects",
 * "Bypass", "Decay") and a value of it (the chain by its effects' names, a
 * value with its unit); null for a console value. `enabled`: whether any
 * Host FX value is shown (the effects are read only then).
 */
export function useHostFxValueText(
  enabled: boolean,
): (value: MixValue, shown: MixParamValue | null) => HostFxValueText | null {
  const { t } = useTranslation('mixing')
  const { data } = useHostFxEffects(enabled)
  const effects = data?.effects ?? []
  const plugins = data?.installed.plugins ?? []
  const nameOf = (effect: string, id: string) =>
    effects.find((e) => e.id === effect)?.name ??
    plugins.find((p) => p.id === effect)?.name ??
    id

  return ({ target, param }, shown) => {
    if (target.kind !== 'hostfx') return null
    const builtIn: EffectInfo | undefined = effects.find(
      (e) => e.id === target.type,
    )
    const paramId = param.slice(param.indexOf('/') + 1)
    const info = param.startsWith('param/')
      ? builtIn?.params.find((p) => p.id === paramId)
      : undefined
    const valueText = (): string => {
      if (shown === null) return t('changes.unknown')
      if (param === 'chain') {
        const chain = JSON.parse(String(shown)) as ChainEffect[]
        return chain.length
          ? chain.map((e) => nameOf(e.effect, e.id)).join(', ')
          : t('hostFx.logged.noEffects')
      }
      if (param === 'bypass')
        return t(shown ? 'hostFx.logged.bypassed' : 'hostFx.logged.on')
      if (info && typeof shown === 'number') return paramValueText(info, shown)
      return String(shown)
    }
    const label =
      param === 'chain'
        ? t('hostFx.logged.chain')
        : param === 'bypass'
          ? t('hostFx.logged.bypass')
          : param.startsWith('plugin/')
            ? t('hostFx.logged.pluginParam', { id: paramId })
            : (info?.name ?? paramId)
    return { param: label, value: valueText() }
  }
}
