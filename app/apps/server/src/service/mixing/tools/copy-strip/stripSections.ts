/** X AIR Edit's Paste sections: what of a strip's settings a paste takes. */
export const STRIP_SECTIONS = [
  'config',
  'input',
  'gate',
  'eq',
  'comp',
  'sends',
] as const
export type StripSection = (typeof STRIP_SECTIONS)[number]

/** Which Paste section a strip parameter is in: its name, colour and source; preamp; gate; EQ; compressor; or its sends, fader, pan, groups and insert. */
export function stripSectionOf(param: string): StripSection {
  if (/^(name|color|config\/)/.test(param)) return 'config'
  if (/^(?:preamp|tool)\//.test(param)) return 'input'
  if (param.startsWith('gate/')) return 'gate'
  if (/^g?eq\//.test(param)) return 'eq'
  if (param.startsWith('dyn/')) return 'comp'
  return 'sends'
}
