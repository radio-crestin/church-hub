/**
 * `value` as JSON to write inside an inline <script>: `<` escaped, so no
 * text in it can close the element.
 */
export function inlineJson(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}
