import { configurationOf } from './configurationParam'
import { consoleValues } from './consoleValues'
import type { MixerValue } from './types'
import { listSavedConsoles } from '../../consoles/listSavedConsoles'
import type { MixParamValue } from '../../types'
import { readConfigurationRow } from '../configurations/configurationRow'
import { copyVirtualMixer } from '../virtual/virtualMixerCopy'

const json = (value: unknown) => (value ? JSON.stringify(value) : '')

/** What a mixer has for one of its own settings: '' for none (`saved`: it doesn't exist), null once the mixer is gone. */
export function readMixerValue({
  target: { mixer: kind, id },
  param,
}: Pick<MixerValue, 'target' | 'param'>): MixParamValue | null {
  const configId = configurationOf(param)
  if (configId !== null) return readConfigurationRow({ kind, id }, configId)
  if (kind === 'virtual') {
    const copy = copyVirtualMixer(id)
    if (param === 'saved') return json(copy)
    if (!copy) return null
    if (param === 'name') return copy.mixer.name ?? ''
    if (param === 'roomId') return copy.mixer.roomId ?? ''
    if (param === 'sourceConsoleId') return copy.mixer.sourceConsoleId ?? ''
    return null
  }
  const saved = listSavedConsoles().find((console) => console.id === id)
  if (param === 'saved') return json(saved)
  if (!saved) return null
  return consoleValues(saved)[param] ?? null
}
