/** A graphic EQ band's name from its parameter (`geq/1k25` → "1.25k", `geq/31.5` → "31.5"). */
export function geqBandName(param: string): string {
  return (param.split('/')[1] ?? '').replace(/^(\d+)k(\d+)$/, '$1.$2k')
}
