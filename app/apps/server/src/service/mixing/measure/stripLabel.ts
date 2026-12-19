const NAMES: Record<string, string> = {
  ch: 'Ch',
  bus: 'Bus',
  mtx: 'Matrix',
  auxin: 'Aux in',
  fxrtn: 'FX return',
  rtn: 'FX return',
}

/** A strip or mix in words: "/bus/1" → "Bus 1", "/lr" → "Main LR", "/rtn/aux" → "Aux return". */
export function stripLabel(prefix: string): string {
  if (prefix === '/lr' || prefix === '/main/st') return 'Main LR'
  if (prefix === '/main/m') return 'Main C/mono'
  if (prefix === '/rtn/aux') return 'Aux return'
  const match = /^\/(\w+)\/(\d+)$/.exec(prefix)
  const name = match?.[1] ? NAMES[match[1]] : undefined
  return name ? `${name} ${Number(match?.[2])}` : prefix
}
