/** The markup palette, like iPad Markup: few, clear colours. Red first. */
export const MARKUP_COLORS = [
  { value: '#ef4444', nameKey: 'common:feedback.colorRed' },
  { value: '#facc15', nameKey: 'common:feedback.colorYellow' },
  { value: '#22c55e', nameKey: 'common:feedback.colorGreen' },
  { value: '#3b82f6', nameKey: 'common:feedback.colorBlue' },
  { value: '#111827', nameKey: 'common:feedback.colorBlack' },
  { value: '#ffffff', nameKey: 'common:feedback.colorWhite' },
] as const

export const DEFAULT_MARKUP_COLOR: string = MARKUP_COLORS[0].value
