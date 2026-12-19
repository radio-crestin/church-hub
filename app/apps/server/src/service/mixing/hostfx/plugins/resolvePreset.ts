import { closeMatches, closeText } from './closeMatches'
import type { PluginPresets } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A preset's name as the engine takes it: a file's (or folder/name) before a factory one, any case. */
export function resolvePreset(
  presets: PluginPresets,
  wanted: string,
  pluginName: string,
): string {
  const lower = wanted.trim().toLowerCase()
  const fileNames = presets.files.flatMap((f) =>
    f.folder ? [`${f.folder}/${f.name}`, f.name] : [f.name],
  )
  const found = [...fileNames, ...presets.factory].find(
    (name) => name.toLowerCase() === lower,
  )
  if (found) return found
  const all = [...presets.files.map((f) => f.name), ...presets.factory]
  if (!all.length) {
    throw new MixingInputError(
      `${pluginName} has no presets yet: save one with host_fx_preset_save.`,
    )
  }
  const close =
    closeText(closeMatches(wanted, all)) ||
    ` It has: ${all.slice(0, 12).join(', ')}${all.length > 12 ? '…' : ''}.`
  throw new MixingInputError(
    `${pluginName} has no preset "${wanted}".${close} (host_fx_presets lists them.)`,
  )
}
