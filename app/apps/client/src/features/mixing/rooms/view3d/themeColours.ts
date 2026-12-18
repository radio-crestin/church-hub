import { Color } from 'three'

/** The design tokens (tokens.css --ch-*) the 3D view draws with, read from the page so both themes match. */
export function themeColours() {
  const style = getComputedStyle(document.documentElement)
  const token = (name: string) => {
    const value = style.getPropertyValue(`--ch-${name}`).trim()
    if (!value) throw new Error(`No --ch-${name} colour token on the page`)
    return new Color(value)
  }
  return {
    background: token('app'),
    surface: token('field'),
    edge: token('fg-hint'),
    item: token('fg'),
    hint: token('line-strong'),
    selected: token('focus'),
  }
}
