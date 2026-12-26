/** A countdown's message as an announcement slide's HTML, line for line. */
export function messageHtml(message: string): string {
  const escaped = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return `<p>${escaped.split('\n').join('<br>')}</p>`
}
