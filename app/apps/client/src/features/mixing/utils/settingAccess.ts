import type { MixParam, SettingAccess } from '../types'

// The server's allowlist (service/mixing/console/settingAccess.ts), to offer only what this person may change.
const STRIP_MIX =
  /^(?:mix\/(?:pan|\d{2}\/(?:on|level|pan))|(?:eq|geq|dyn|gate)\/.+|insert\/on)$/
const STRIP_CONFIRM = /^config\/(?:source|insrc|rtnsrc)$/
const CONSOLE_MIX = /^(?:dca\/\d+\/(?:fader|on)|config\/mute\/\d+)$/
const CONSOLE_CONFIRM =
  /^(?:headamp\/\d+\/(?:gain|phantom)$|routing\/|config\/routing\/|outputs\/)/

/** Who may set a parameter: the mix families with mixing.use, the rest with mixing.setup (and a confirmation for routing, preamp gain and 48 V). */
export function settingAccess({ target, param }: MixParam): SettingAccess {
  if (param === 'on' || param === 'level') return 'mix'
  if (target.kind === 'console') {
    if (CONSOLE_MIX.test(param)) return 'mix'
    return CONSOLE_CONFIRM.test(param) ? 'confirm' : 'setup'
  }
  if (STRIP_MIX.test(param)) return 'mix'
  return STRIP_CONFIRM.test(param) ? 'confirm' : 'setup'
}

/** What this person may change beyond the mix: the page (mixing.use) changes the mix itself. */
export interface EditRights {
  canSetup: boolean
}

/** This person may change (or revert) the parameter in a mix. */
export const mayEditParam = (param: MixParam, rights: EditRights) =>
  settingAccess(param) === 'mix' || rights.canSetup
