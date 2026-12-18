import {
  XAIR_CH_RTNSRC_VALUES,
  XAIR_RTN_RTNSRC_VALUES,
  xairEnumIndex,
} from '@church-hub/mixer-osc'

/** The USB channel a rtnsrc value names: a channel's U01-U18, a return pair's U0102-U1718 (its first). */
export function usbOfReturnSource(
  strip: number,
  value: string | number | undefined,
): number | undefined {
  if (strip <= 16) {
    const index = xairEnumIndex(value, XAIR_CH_RTNSRC_VALUES)
    return index === undefined ? undefined : index + 1
  }
  const index = xairEnumIndex(value, XAIR_RTN_RTNSRC_VALUES)
  return index === undefined ? undefined : index * 2 + 1
}
