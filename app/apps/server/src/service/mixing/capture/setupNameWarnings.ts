import type { CaptureSetup } from './types'

const said = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((m) => Number(m[1]))

/**
 * Warnings when a setup's name or id names a USB channel or an input it no
 * longer records ("XR18 USB 16" that records USB 13): agents quote names, so
 * a stale number misleads. The fields are the truth.
 */
export function setupNameWarnings(setup: CaptureSetup): string[] {
  const usb = setup.mixer?.usbChannel ?? setup.computer.inputChannel
  const input = setup.mixer?.input
  const rename = `rename it (capture_save_setup with setupId "${setup.id}" and a new name)`
  return (
    [
      ['name', setup.name],
      ['id', setup.id],
    ] as const
  ).flatMap(([what, text]) => {
    const usbs = said(text, /\busb[\s_-]*(\d{1,2})\b/gi).filter(
      (n) => n !== usb,
    )
    const inputs =
      input === undefined
        ? []
        : said(text, /\b(?:input|in)[\s_-]*(\d{1,2})\b/gi).filter(
            (n) => n !== input,
          )
    return [
      ...(usbs.length > 0
        ? [
            `${what} says USB ${usbs[0]}, the setup records USB ${usb}: ${rename}.`,
          ]
        : []),
      ...(inputs.length > 0
        ? [
            `${what} says input ${inputs[0]}, the mic is in In ${input}: ${rename}.`,
          ]
        : []),
    ]
  })
}
