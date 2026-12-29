import type { TFunction } from 'i18next'

/** The mixes a WING lists by their sides: BUS 5 and 6 are the left and right of Bus 3. */
const STEREO: Record<string, string> = {
  BUS: 'bus',
  MAIN: 'extramain',
  MTX: 'matrix',
}

/** One source of a WING's group in words: "Input 3", "Bus 3 L", "USB 12". */
export function sourceNumberLabel(
  group: string,
  number: number,
  t: TFunction,
): string {
  const mix = STEREO[group]
  if (mix) {
    return t(`mixing:detail.setup.side.${number % 2 ? 'left' : 'right'}`, {
      name: t(`mixing:strip.${mix}`, { number: Math.ceil(number / 2) }),
    })
  }
  if (group === 'LCL') return t('mixing:detail.setup.socket', { number })
  if (group === 'USB') return t('mixing:detail.setup.usb', { number })
  return String(number)
}
