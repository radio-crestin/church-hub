import { readHostFxSettings } from './readHostFxSettings'
import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'

/** Refuses installed plug-ins until an administrator allowed them on this PC. */
export function requirePluginsAllowed(): void {
  if (readHostFxSettings().pluginsAllowed) return
  throw new MixingInputError(
    "Installed plug-ins are off on this computer: they run other companies' code. An administrator turns them on (host_fx_settings pluginsAllowed).",
    text('refused.pluginsOff'),
  )
}
