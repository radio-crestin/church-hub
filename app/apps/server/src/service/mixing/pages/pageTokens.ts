/**
 * The colour tokens of app/apps/client/src/styles/tokens.css (keep them in
 * step) for what agents draw in a sandboxed frame (pages, question UI),
 * light and dark, as `--ch-<name>` variables.
 */
export const LIGHT_TOKENS = {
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
  'live-tint': 'rgba(206, 44, 49, 0.05)',
  'live-fill': '#ce2c31',
  key: '#7d5c00',
  bookmark: '#a67c00',
  ok: '#1f9d55',
  meter: '#1a8a45',
  'meter-hot': '#a86d00',
  clip: '#e01e25',
  warning: '#a84300',
  'warning-tint': 'rgba(168, 67, 0, 0.08)',
  'warning-fill': '#a84300',
  danger: '#be123c',
  'danger-tint': 'rgba(190, 18, 60, 0.07)',
  'danger-fill': '#be123c',
}

export const DARK_TOKENS: typeof LIGHT_TOKENS = {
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
  'live-tint': 'rgba(235, 87, 87, 0.06)',
  'live-fill': '#ce2c31',
  key: '#f0c040',
  bookmark: '#f5c041',
  ok: '#30d158',
  meter: '#3ccf6e',
  'meter-hot': '#f2b233',
  clip: '#ff3b3b',
  warning: '#ff8a3d',
  'warning-tint': 'rgba(255, 138, 61, 0.1)',
  'warning-fill': '#a84300',
  danger: '#fb7185',
  'danger-tint': 'rgba(251, 113, 133, 0.1)',
  'danger-fill': '#be123c',
}

const vars = (tokens: typeof LIGHT_TOKENS) =>
  Object.entries(tokens)
    .map(([name, value]) => `--ch-${name}:${value};`)
    .join('')

/** The tokens as CSS: light, dark by `data-theme` on <html>, else by the system's scheme. */
export const TOKEN_CSS = [
  `:root{color-scheme:light;${vars(LIGHT_TOKENS)}}`,
  `:root[data-theme=dark]{color-scheme:dark;${vars(DARK_TOKENS)}}`,
  `@media (prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;${vars(DARK_TOKENS)}}}`,
].join('\n')
