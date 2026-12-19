/** The classes written in className="…", className={'…'} or className={`…`} (static text only). */
export function classNames(source: string): string[] {
  const names = new Set<string>()
  const attributes = source.matchAll(
    /className\s*=\s*\{?\s*(["'`])([^"'`]*)\1/g,
  )
  for (const [, , value = ''] of attributes) {
    for (const name of value.split(/\s+/)) {
      if (name && !name.includes('${')) names.add(name)
    }
  }
  return [...names]
}
