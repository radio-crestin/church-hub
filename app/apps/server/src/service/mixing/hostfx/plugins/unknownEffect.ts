import { closeMatches, closeText } from './closeMatches'
import type { PluginDescription } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { EFFECTS_CATALOG } from '../catalog/effectsCatalog'

/** No built-in effect or installed plug-in by that name: the error names close ones. */
export function unknownEffect(
  wanted: string,
  plugins: PluginDescription[] | null,
): MixingInputError {
  const names = [
    ...EFFECTS_CATALOG.flatMap((e) => [e.id, e.name]),
    ...(plugins ?? []).filter((p) => p.effect).map((p) => p.name),
  ]
  const where = plugins
    ? 'host_fx_effects and host_fx_plugins list them'
    : 'host_fx_effects lists them'
  return new MixingInputError(
    `No host effect or installed plug-in "${wanted}".${closeText(closeMatches(wanted, names))} (${where}.)`,
  )
}
