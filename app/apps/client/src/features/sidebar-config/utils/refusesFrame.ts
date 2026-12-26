/**
 * Whether a frame-ancestors source lets in the app's page at `ancestor`. One
 * that names sites never does: none of them is the app.
 */
function letsIn(source: string, ancestor: URL): boolean {
  const isWeb = /^https?:$/.test(ancestor.protocol)
  // `*` is any web page: the iPhone app's own scheme (tauri:) is not one.
  if (source === '*') return isWeb
  if (source === ancestor.protocol) return true
  return source === 'http:' && ancestor.protocol === 'https:'
}

/**
 * Whether a site's response headers forbid showing it in a frame of the app's
 * page at `appOrigin`, as the webview will apply them: every policy's
 * frame-ancestors, else X-Frame-Options.
 */
export function refusesFrame(headers: Headers, appOrigin: string): boolean {
  const ancestor = new URL(appOrigin)
  const policies = (headers.get('content-security-policy') ?? '')
    .toLowerCase()
    .split(',')
    .flatMap((policy) => {
      const directive = policy
        .split(';')
        .map((part) => part.trim().split(/\s+/))
        .find(([name]) => name === 'frame-ancestors')
      return directive ? [directive.slice(1)] : []
    })
  if (policies.length > 0) {
    return policies.some(
      (sources) => !sources.some((source) => letsIn(source, ancestor)),
    )
  }
  return (headers.get('x-frame-options') ?? '')
    .toLowerCase()
    .split(',')
    .some((option) => ['deny', 'sameorigin'].includes(option.trim()))
}
