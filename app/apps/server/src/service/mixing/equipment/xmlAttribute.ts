/** An attribute's value in an opening tag (`office:value="20"`), or undefined. */
export function xmlAttribute(open: string, name: string): string | undefined {
  const at = new RegExp(
    `\\s${name.replace(/[\\^$.*+?()[\]{}|:-]/g, '\\$&')}\\s*=\\s*("[^"]*"|'[^']*')`,
  )
  return at.exec(open)?.[1]?.slice(1, -1)
}
