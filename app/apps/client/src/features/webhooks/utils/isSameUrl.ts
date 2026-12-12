/** The URL as the server stores it; as typed while it doesn't parse. */
function normalize(value: string): string {
  // Not URL.parse: older WebKit (the macOS app's webview) lacks it.
  try {
    return new URL(value.trim()).toString()
  } catch {
    return value.trim()
  }
}

/** Whether two URLs are the same address, as the server compares them. */
export function isSameUrl(a: string, b: string): boolean {
  return normalize(a) === normalize(b)
}
