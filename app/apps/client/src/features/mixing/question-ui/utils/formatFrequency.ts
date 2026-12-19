import { formatQuantity } from './formatQuantity'

/** A frequency as a sound tech says it: "300 Hz", "2.5 kHz", "12 kHz". */
export function formatFrequency(hz: number, language: string): string {
  return hz >= 1000
    ? formatQuantity(hz / 1000, 'kHz', language)
    : formatQuantity(hz, 'Hz', language, { digits: 0 })
}
