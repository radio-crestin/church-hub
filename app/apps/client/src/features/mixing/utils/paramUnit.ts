/** The unit a parameter's number is in, by its name: dB, Hz, ms or none. */
export function paramUnit(param: string): 'dB' | 'Hz' | 'ms' | '%' | null {
  const last = param.split('/').at(-1) ?? param
  if (/^(level|g|thr|range|mgain|trim|gain|knee)$/.test(last)) return 'dB'
  if (param === 'preamp/hpf' || last === 'f') return 'Hz'
  if (/^(attack|hold|release|time)$/.test(last)) return 'ms'
  if (last === 'mix' || /^par\/\d+$/.test(param)) return '%'
  return null
}
