/**
 * An address without the name and password typed in it: everyone who sees the
 * presentation, or the list of the pages used, would read them.
 */
export function withoutSignIn(address: URL): URL {
  const url = new URL(address)
  url.username = ''
  url.password = ''
  return url
}
