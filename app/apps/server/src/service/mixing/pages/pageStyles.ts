import { TOKEN_CSS } from './pageTokens'

/**
 * Church Hub's look for agent pages (no Tailwind): the colour tokens
 * (pageTokens.ts) and plain element styles.
 */
export const PAGE_STYLES = [
  TOKEN_CSS,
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
