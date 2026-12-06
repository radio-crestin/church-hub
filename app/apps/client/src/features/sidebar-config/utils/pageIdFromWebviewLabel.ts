/**
 * The sidebar page a webview shows, from its label: `custom-page-<id>` inside
 * the app (webviewManager), `page-<id>` in a window of its own
 * (pageWindowManager). Null for any other webview.
 */
export function pageIdFromWebviewLabel(label: string): string | null {
  const match = label.match(/^(?:custom-page-|page-)(.+)$/)
  return match ? match[1] : null
}
