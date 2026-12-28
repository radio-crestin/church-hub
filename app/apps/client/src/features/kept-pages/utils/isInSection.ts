/** Whether `pathname` is the page `section` or one under it. */
export function isInSection(pathname: string, section: string): boolean {
  return `${pathname}/`.startsWith(`${section}/`)
}
