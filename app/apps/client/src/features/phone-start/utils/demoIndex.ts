/** The demo page's place in the page's history (keepDemoInPageHistory), 0 on its first page. */
export function demoIndexOf(state: unknown): number | undefined {
  const index = (state as { demoIndex?: unknown } | null)?.demoIndex
  return typeof index === 'number' ? index : undefined
}
