import { UI_BRIDGE } from './uiBridge'
import { escapeHtml } from '../../pages/escapeHtml'
import { inlineScript } from '../../pages/inlineScript'
import { PAGE_CSP } from '../../pages/pageCsp'
import { TOKEN_CSS } from '../../pages/pageTokens'
import { PREACT_SCRIPT } from '../../pages/preactScript'

const BASE_CSS =
  '@layer base{html,body{background:transparent}body{margin:0;font:14px/1.5 var(--font-sans);color:var(--ch-fg-body);-webkit-font-smoothing:antialiased}}'

const jsonScript = (value: unknown) =>
  JSON.stringify(value ?? null).replace(/</g, '\\u003c')

/**
 * An agent-made component as the self-contained HTML of its sandboxed frame:
 * the page CSP (no network), its data, the bridge, the tokens and its
 * Tailwind CSS, Preact as React, then the component rendered with its data.
 * The app adds data-theme to <html lang="en"> before showing it.
 */
export function renderUiFrame(frame: {
  title: string
  component: string
  css: string
  data: unknown
}): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    `<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">`,
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(frame.title)}</title>`,
    `<script type="application/json" id="church-hub-data">${jsonScript(frame.data)}</script>`,
    `<script>${UI_BRIDGE}</script>`,
    `<style>${TOKEN_CSS}\n${BASE_CSS}\n${frame.css.replace(/<\/(style)/gi, '<\\/$1')}</style>`,
    `<script>${PREACT_SCRIPT}</script>`,
    '</head>',
    '<body>',
    '<div id="root"></div>',
    `<script>\ntry {\nconst App = ${inlineScript(frame.component)};\n` +
      "ReactDOM.render(React.createElement(App, { data: churchHub.data }), document.getElementById('root'));\n" +
      'churchHub.ready();\n} catch (error) { churchHub.fail(error); }\n</script>',
    '</body>',
    '</html>',
  ].join('\n')
}
