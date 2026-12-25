/**
 * Building blocks of the factory slide design: the bundled fonts, the colour
 * palette and helpers that turn a box on the screen into element configs.
 * Every value is in the units the screen editor uses (% of the screen, px of
 * font at the screen's own size).
 */

import type { ScreenLayout } from './screenLayouts'

/** Fonts bundled with the client (see bundledFonts.ts there). */
export const FONTS = {
  /** Lyrics, scripture, body text: compact, very legible from far away. */
  text: 'Fira Sans',
  /** References, labels, announcements, clock: strong geometric titles. */
  title: 'Montserrat',
} as const

export const COLORS = {
  text: '#ffffff',
  /** Warm gold for references, the song's key and title and "Amin": hierarchy at a glance. */
  accent: '#f4c86a',
  /** Secondary labels (who reads, next slide). */
  muted: '#cbd3de',
  background: '#000000',
} as const

type Unit = '%' | 'px'

/** Distances from the screen edges, in % of the screen. */
export interface Box {
  top: number
  right: number
  bottom: number
  left: number
}

export interface TextSlot {
  box: Box
  maxFontSize: number
  alignment: 'left' | 'center' | 'right'
  verticalAlignment?: 'top' | 'middle' | 'bottom'
  hidden?: boolean
}

function edge(value: number, unit: Unit = '%') {
  return { enabled: true, value, unit }
}

/** Constraints pinned to all four edges plus the matching size, so the editor shows the same box. */
export function boxPlacement(box: Box) {
  return {
    constraints: {
      top: edge(box.top),
      right: edge(box.right),
      bottom: edge(box.bottom),
      left: edge(box.left),
    },
    size: {
      width: 100 - box.left - box.right,
      widthUnit: '%' as Unit,
      height: 100 - box.top - box.bottom,
      heightUnit: '%' as Unit,
    },
  }
}

export function textStyle(overrides: Record<string, unknown> = {}) {
  return {
    fontFamily: FONTS.text,
    maxFontSize: 100,
    autoScale: true,
    color: COLORS.text,
    bold: false,
    italic: false,
    underline: false,
    alignment: 'center',
    verticalAlignment: 'middle',
    lineHeight: 1.3,
    shadow: false,
    compressLines: false,
    lineSeparator: 'space',
    ...overrides,
  }
}

type SlotName = {
  [K in keyof ScreenLayout]: ScreenLayout[K] extends TextSlot ? K : never
}[keyof ScreenLayout]

/**
 * A text element placed in the layout's `slotName` slot, styled by `style` on
 * top of the shared defaults, with the screen's factory transitions.
 */
export function textElement(
  layout: ScreenLayout,
  slotName: SlotName,
  style: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) {
  const slot = layout[slotName]
  return {
    ...boxPlacement(slot.box),
    style: textStyle({
      maxFontSize: slot.maxFontSize,
      alignment: slot.alignment,
      verticalAlignment: slot.verticalAlignment ?? 'middle',
      ...style,
    }),
    ...layout.transitions,
    ...(slot.hidden ? { hidden: true } : {}),
    ...extra,
  }
}
