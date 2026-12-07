/** Fills `{{name}}` placeholders, the i18next syntax of the locale files. */
export function fill(
  template: string,
  values: Record<string, string | number>,
) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
    String(values[name] ?? ''),
  )
}
