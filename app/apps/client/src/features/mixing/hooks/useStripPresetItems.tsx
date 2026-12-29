import {
  DYN_PRESET_NAMES,
  GATE_PRESET_NAMES,
  type StripPresetId,
  stripPreset,
} from '@church-hub/mixer-osc/presets'
import { useQueryClient } from '@tanstack/react-query'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ActionMenuItem } from '~/ui/menu'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { MIX_PARAMS_QUERY_KEY, MIX_STATE_QUERY_KEY } from '../constants'
import { applyMixValues } from '../service/applyMixValues'
import type { Device } from '../utils/deviceChain'
import { mixingErrorKey } from '../utils/mixingErrorKey'

const logger = createLogger('app:mixing')

const presetIds = (device: Device): StripPresetId[] => {
  if (device.kind === 'gate')
    return GATE_PRESET_NAMES.map((n) => `gate:${n}` as const)
  if (device.kind === 'dyn')
    return DYN_PRESET_NAMES.map((n) => `dyn:${n}` as const)
  if (device.kind === 'eq') return ['eq:reset']
  return []
}

/** Whether the device takes X AIR Edit's modes: an X32's and an X Air's do. */
function fitsPresets({ kind, params }: Device): boolean {
  if (kind === 'eq') return true
  const mode = params.find((info) => info.param === `${kind}/mode`)
  const needs = kind === 'gate' ? 'EXP2' : 'COMP'
  return (
    mode === undefined ||
    (mode.type.kind === 'enum' &&
      mode.type.values.includes(needs) &&
      !mode.type.values.includes('76LA'))
  )
}

/**
 * The "⋯" menu's presets for a gate or a compressor (X AIR Edit's Kick,
 * Snare, Vocal…) and the EQ's Reset: each writes its values as one change
 * (one Undo), the ones the strip has.
 */
export function useStripPresetItems(
  device: Device,
  disabled?: boolean,
): ActionMenuItem[] {
  const { t } = useTranslation('mixing')
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const target = device.params[0]?.target
  if (!target) return []
  const has = new Set(device.params.map((info) => info.param))
  const bandsWith = (field: string) =>
    device.params.filter((info) =>
      new RegExp(`^eq/\\d+/${field}$`).test(info.param),
    ).length
  const eqBands = bandsWith('type')
  // Another mixer's gates, compressors and bands (a WING's) aren't the ones these settings are for.
  if (!fitsPresets(device) || eqBands !== bandsWith('f')) return []

  const apply = (id: StripPresetId) => {
    const changes = Object.entries(stripPreset(id, eqBands))
      .filter(([param]) => has.has(param))
      .map(([param, value]) => ({ target, param, value }))
    applyMixValues(changes)
      .catch((error: unknown) => {
        logger.warn('Preset refused', { id, error: String(error) })
        showToast(t(mixingErrorKey(error)), 'error')
      })
      .finally(() => {
        void queryClient.invalidateQueries({ queryKey: MIX_PARAMS_QUERY_KEY })
        void queryClient.invalidateQueries({ queryKey: MIX_STATE_QUERY_KEY })
      })
  }

  return presetIds(device).map((id) => {
    const [kind, name] = id.split(':')
    const isReset = id === 'eq:reset'
    return {
      id,
      label: isReset
        ? t('detail.preset.eqReset')
        : t('detail.preset.named', { name: t(`detail.preset.${name}`) }),
      description: isReset
        ? t('detail.preset.eqResetHint')
        : t(`detail.preset.${kind}Hint`),
      icon: isReset ? (
        <RotateCcw size={18} strokeWidth={1.5} />
      ) : (
        <SlidersHorizontal size={18} strokeWidth={1.5} />
      ),
      onSelect: () => apply(id),
      disabled,
      testId: `mixing-device-${device.kind}-preset-${name}`,
    }
  })
}
