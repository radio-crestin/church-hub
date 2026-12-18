/** The first "<base> n" not taken yet, so a new speaker or mic gets its own id. */
export function nextName(base: (n: number) => string, taken: string[]) {
  const names = new Set(taken.map((name) => name.toLowerCase()))
  let n = taken.length + 1
  while (names.has(base(n).toLowerCase())) n += 1
  return base(n)
}
