import type { Theme } from '~/service/theme'

/** The frame's HTML in the app's theme from its first paint (later changes go in as a message). */
export function themedFrameHtml(html: string, theme: Theme): string {
  return html.replace(
    '<html lang="en">',
    `<html lang="en" data-theme="${theme}">`,
  )
}
