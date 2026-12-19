import { useTranslation } from 'react-i18next'

import { useHostFxEffects } from './useHostFxEffects'
import type { MixChange, MixParamValue } from '../../types'
import type { ChainEffect, EffectInfo } from '../types'
import { paramValueText } from '../utils/paramValueText'

export interface HostFxChangeText {
  param: string
  before: string
  after: string
}

/**
 * A Host FX change as Changes shows it, in the person's language: the
 * parameter ("Effects", "Bypass", "Decay") and its values before and after
 * (the chain by its effects' names, a value with its unit); null for a
 * console change.
 */
export function useHostFxChangeText(
  change: MixChange,
  asked: MixParamValue | null,
): HostFxChangeText | null {
  const { t } = useTranslation('mixing')
  const { target, param } = change.change
  const isHostFx = target.kind === 'hostfx'
  const { data } = useHostFxEffects(isHostFx)
  if (target.kind !== 'hostfx') return null
  const effects = data?.effects ?? []
  const plugins = data?.installed.plugins ?? []
  const nameOf = (effect: string, id: string) =>
    effects.find((e) => e.id === effect)?.name ??
    plugins.find((p) => p.id === effect)?.name ??
    id
  const builtIn: EffectInfo | undefined = effects.find(
    (e) => e.id === target.type,
  )
  const paramId = param.slice(param.indexOf('/') + 1)
  const info = param.startsWith('param/')
    ? builtIn?.params.find((p) => p.id === paramId)
    : undefined

  const valueText = (value: MixParamValue | null): string => {
    if (value === null) return t('changes.unknown')
    if (param === 'chain') {
      const chain = JSON.parse(String(value)) as ChainEffect[]
      return chain.length
        ? chain.map((e) => nameOf(e.effect, e.id)).join(', ')
        : t('hostFx.logged.noEffects')
    }
    if (param === 'bypass')
      return t(value ? 'hostFx.logged.bypassed' : 'hostFx.logged.on')
    if (info && typeof value === 'number') return paramValueText(info, value)
    return String(value)
  }

  const label =
    param === 'chain'
      ? t('hostFx.logged.chain')
      : param === 'bypass'
        ? t('hostFx.logged.bypass')
        : param.startsWith('plugin/')
          ? t('hostFx.logged.pluginParam', { id: paramId })
          : (info?.name ?? paramId)
  return {
    param: label,
    before: valueText(change.before),
    after: valueText(asked),
  }
}
