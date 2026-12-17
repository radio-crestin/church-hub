/** The token colours a canvas draws with, read from the theme. */
export interface MeterColors {
  fg: string
  label: string
  hint: string
  field: string
  line: string
  meter: string
  meterHot: string
  clip: string
}

let colors: MeterColors | null = null

function read(): MeterColors {
  const style = getComputedStyle(document.documentElement)
  const token = (name: string) => style.getPropertyValue(`--ch-${name}`).trim()
  return {
    fg: token('fg'),
    label: token('fg-label'),
    hint: token('fg-hint'),
    field: token('field'),
    line: token('line'),
    meter: token('meter'),
    meterHot: token('meter-hot'),
    clip: token('clip'),
  }
}

/** The tokens as the theme has them now; read again when light and dark switch (the `dark` class on <html>). */
export function meterColors(): MeterColors {
  if (!colors) {
    colors = read()
    new MutationObserver(() => {
      colors = read()
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
  }
  return colors
}
