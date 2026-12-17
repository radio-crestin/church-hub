import { compileComponent } from './compileComponent'
import { escapeHtml } from './escapeHtml'
import { inlineScript } from './inlineScript'
import { PAGE_BRIDGE } from './pageBridge'
import { PAGE_CSP } from './pageCsp'
import { PAGE_STYLES } from './pageStyles'
import { preactRuntime } from './preactRuntime' with { type: 'macro' }
import type { PageSource } from './types'

const PREACT = preactRuntime()

/** `<!doctype>`, `<html …>` and `<head …>` at the start of an html page, each optional. */
const PAGE_START =
  /^(?:\s|<!--[\s\S]*?-->)*(<!doctype[^>]*>)?(?:\s|<!--[\s\S]*?-->)*(<html\b[^>]*>)?(?:\s|<!--[\s\S]*?-->)*(<head\b[^>]*>)?/i

const jsonScript = (value: unknown) =>
  JSON.stringify(value ?? null).replace(/</g, '\\u003c')

/** The head every page starts with: the CSP first, then its data, the bridge and the kit. */
function headTags(source: PageSource): string {
  return [
    `<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">`,
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    `<title>${escapeHtml(source.title)}</title>`,
    `<script type="application/json" id="church-hub-data">${jsonScript(source.data)}</script>`,
    `<script>${PAGE_BRIDGE}</script>`,
    ...(source.kit || source.kind === 'jsx'
      ? [
          `<style>${PAGE_STYLES}</style>`,
          `<script>${inlineScript(PREACT)}</script>`,
        ]
      : []),
  ].join('\n')
}

/** A JSX page: its component rendered with the page's data, again on every 'data' event. */
function jsxBody(jsx: string): string {
  const component = compileComponent(jsx)
  return [
    '<body>',
    '<div id="root"></div>',
    `<script>\ntry {\nconst Page = ${inlineScript(component)};\n` +
      "const Root = () => React.createElement(Page, { data: churchHub.useLive('data', churchHub.data) });\n" +
      "ReactDOM.render(React.createElement(Root), document.getElementById('root'));\n" +
      '} catch (error) { churchHub.showError(error); }\n</script>',
    '</body>',
  ].join('\n')
}

/**
 * A page as the self-contained HTML the app shows in a sandboxed frame: the
 * CSP as the first element of its <head> however the agent wrote it (its
 * leading doctype, <html> and <head> tags are replaced by ours, so its head
 * follows ours; a later <head> only adds to it), the bridge, and
 * unless `kit` is false Church Hub's stylesheet and Preact as React.
 * Throws MixingInputError when the JSX doesn't compile.
 */
export function renderPage(source: PageSource): string {
  const body = source.kind === 'jsx' ? jsxBody(source.source) : null
  const head = headTags(source)
  if (body !== null) {
    return `<!doctype html>\n<html lang="en">\n<head>\n${head}\n</head>\n${body}\n</html>\n`
  }
  const start = PAGE_START.exec(source.source)
  const [matched = '', doctype, html, ownHead] = start ?? []
  const rest = source.source.slice(matched.length)
  // Only its language is kept from the agent's <html>: an attribute could hide a '>' that swallows our CSP.
  const lang = /\blang="([\w-]+)"/i.exec(html ?? '')?.[1] ?? 'en'
  const open = `<!doctype html>\n<html lang="${lang}">\n<head>\n${head}\n`
  if (ownHead) return `${open}${rest}`
  if (doctype || html) return `${open}</head>\n${rest}`
  // A fragment: the page around it.
  return `${open}</head>\n<body>\n${rest}\n</body>\n</html>\n`
}
