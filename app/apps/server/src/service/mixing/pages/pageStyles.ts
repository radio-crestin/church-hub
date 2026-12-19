/**
 * Church Hub's look for agent pages (no Tailwind): the colour tokens of
 * app/apps/client/src/styles/tokens.css (keep them in step) as --ch-*
 * variables, light and dark by the system's colour scheme or the
 * `data-theme` the app sets on <html>, and plain element styles.
 */
const LIGHT = {
  app: '#f1f1f1',
  panel: '#ffffff',
  field: '#f1f1f1',
  raised: '#ffffff',
  selected: '#e6e6e6',
  hover: '#ececec',
  line: '#e3e3e3',
  'line-strong': '#cccccc',
  fg: '#111111',
  'fg-body': '#222222',
  'fg-label': '#444444',
  'fg-hint': '#5e5e5e',
  primary: '#0070dd',
  focus: '#0070dd',
  live: '#ce2c31',
  key: '#7d5c00',
  bookmark: '#a67c00',
  ok: '#1f9d55',
  clip: '#c0179a',
}

const DARK: typeof LIGHT = {
  app: '#111111',
  panel: '#161616',
  field: '#232323',
  raised: '#242424',
  selected: '#2b2b2b',
  hover: '#262626',
  line: '#262626',
  'line-strong': '#3d3d3d',
  fg: '#ffffff',
  'fg-body': '#e6e6e6',
  'fg-label': '#a6a6a6',
  'fg-hint': '#999999',
  primary: '#0070dd',
  focus: '#0099ff',
  live: '#eb5757',
  key: '#f0c040',
  bookmark: '#f5c041',
  ok: '#30d158',
  clip: '#ff5fd2',
}

const vars = (tokens: typeof LIGHT) =>
  Object.entries(tokens)
    .map(([name, value]) => `--ch-${name}:${value};`)
    .join('')

export const PAGE_STYLES = [
  `:root{color-scheme:light;${vars(LIGHT)}}`,
  `:root[data-theme=dark]{color-scheme:dark;${vars(DARK)}}`,
  `@media (prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;${vars(DARK)}}}`,
  '*,*::before,*::after{box-sizing:border-box}',
  "body{margin:0;padding:16px;background:var(--ch-panel);color:var(--ch-fg-body);font:14px/1.5 Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}",
  'h1,h2,h3{margin:0 0 8px;color:var(--ch-fg);font-weight:600;line-height:1.3}',
  'h1{font-size:20px}h2{font-size:16px}h3{font-size:14px}',
  'p{margin:0 0 8px}a{color:var(--ch-primary)}',
  'table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}',
  'th,td{padding:6px 8px;border-bottom:1px solid var(--ch-line);text-align:left}',
  'th{color:var(--ch-fg-label);font-weight:500}',
  'button{padding:4px 10px;border:1px solid var(--ch-line-strong);border-radius:6px;background:var(--ch-field);color:var(--ch-fg);font:inherit;cursor:pointer}',
  'button:hover{background:var(--ch-hover)}',
  'button:focus-visible{outline:2px solid var(--ch-focus);outline-offset:1px}',
  'button:disabled{opacity:.5;cursor:default}',
  'code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;background:var(--ch-field);border-radius:4px}',
  'code{padding:1px 4px}pre{padding:8px 12px;overflow:auto}',
].join('\n')
