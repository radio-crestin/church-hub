import type { MixParam } from './mixParamOfAddress'

/**
 * Who may set a parameter: `mix` with `mixing.control` (the sound of the
 * service), `setup` with `mixing.setup` (the console's configuration), and
 * `confirm` with `mixing.setup` and a person's explicit confirmation each
 * time (what can cut or harm the sound: routing, outputs, preamp gain, 48 V).
 */
export type SettingAccess = 'mix' | 'setup' | 'confirm'

/** A strip's pan and sends, its EQ, dynamics and gate, and its insert switch. */
const STRIP_MIX =
  /^(?:mix\/(?:pan|\d{2}\/(?:on|level|pan))|(?:eq|geq|dyn|gate)\/.+|insert\/on)$/
/** Where a strip's signal comes from. */
const STRIP_CONFIRM = /^config\/(?:source|insrc|rtnsrc)$/
/** A DCA's fader and switch, a mute group's switch. */
const CONSOLE_MIX = /^(?:dca\/\d+\/(?:fader|on)|config\/mute\/\d+)$/
/** Preamp gain and 48 V phantom power, routing and outputs. */
const CONSOLE_CONFIRM =
  /^(?:headamp\/\d+\/(?:gain|phantom)$|routing\/|config\/routing\/|outputs\/)/

/** The access a parameter needs: an allowlist of mix families, everything else setup. */
export function settingAccess({ target, param }: MixParam): SettingAccess {
  if (param === 'on' || param === 'level') return 'mix'
  if (target.kind === 'console') {
    if (CONSOLE_MIX.test(param)) return 'mix'
    return CONSOLE_CONFIRM.test(param) ? 'confirm' : 'setup'
  }
  if (STRIP_MIX.test(param)) return 'mix'
  return STRIP_CONFIRM.test(param) ? 'confirm' : 'setup'
}
