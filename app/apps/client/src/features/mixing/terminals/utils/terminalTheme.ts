import type { ITheme } from '@xterm/xterm'

const ANSI = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'white',
] as const

const capitalise = (name: string) => name[0]?.toUpperCase() + name.slice(1)

/**
 * The terminal's colours from DESIGN.md's tokens, as the page's theme has
 * them now: `bg-panel` behind, `text-body` text, a `text` cursor, and the
 * `term-*` ANSI colours.
 */
export function terminalTheme(
  root: HTMLElement = document.documentElement,
): ITheme {
  const style = getComputedStyle(root)
  const token = (name: string) => style.getPropertyValue(`--ch-${name}`).trim()
  const theme: ITheme = {
    background: token('panel'),
    foreground: token('fg-body'),
    cursor: token('fg'),
    cursorAccent: token('panel'),
    selectionBackground: token('term-selection'),
  }
  const colours = theme as Record<string, string>
  for (const name of ANSI) {
    colours[name] = token(`term-${name}`)
    colours[`bright${capitalise(name)}`] = token(`term-bright-${name}`)
  }
  return theme
}
