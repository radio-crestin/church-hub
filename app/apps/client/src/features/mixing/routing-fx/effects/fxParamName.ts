/** An effect parameter's console name made readable: "PreDelay" → "Pre Delay", "LvlA" → "Lvl A"; a graphic EQ band "1k25" → "1.25k". */
export function fxParamName(name: string): string {
  const band = /^(\d+)k(\d+)$/.exec(name)
  if (band) return `${band[1]}.${band[2]}k`
  const words = name.replace(/([a-z])([A-Z0-9])/g, '$1 $2')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
