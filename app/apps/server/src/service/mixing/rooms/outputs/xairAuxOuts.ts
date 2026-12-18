/** An X Air's aux outs by its model: XR18 and MR18 6, XR16 4, XR12 2. */
export function xairAuxOuts(model: string | undefined): number {
  if (model?.includes('12')) return 2
  if (model?.includes('16')) return 4
  return 6
}
