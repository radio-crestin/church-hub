/** X Air FX returns 1-4 as strip numbers, after the channels (1-16) and the aux return (17, 18 its right side). */
export const XAIR_FX_RETURN_STRIPS = [21, 22, 23, 24]

/** Every X Air strip that can play a USB return: Ch 1-16, the aux return (17), FX returns 1-4 (21-24). */
export const XAIR_USB_RETURN_STRIPS = [
  ...Array.from({ length: 17 }, (_, i) => i + 1),
  ...XAIR_FX_RETURN_STRIPS,
]
