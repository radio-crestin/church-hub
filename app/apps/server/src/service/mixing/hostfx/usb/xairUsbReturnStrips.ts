/**
 * X Air strips by number: 1-16 the channels, 17 (and 18, its right side) the
 * aux return, 21-24 FX returns 1-4. Each switches to its USB return with
 * `preamp/rtnsw`, and `config/rtnsrc` picks which: a channel any of USB 1-18,
 * the aux and FX returns an aligned pair (U0102 … U1718).
 */
export const XAIR_FX_RETURN_STRIPS = [21, 22, 23, 24]

/** Every X Air strip that can play a USB return: Ch 1-16, the aux return (17), FX returns 1-4 (21-24). */
export const XAIR_USB_RETURN_STRIPS = [
  ...Array.from({ length: 17 }, (_, i) => i + 1),
  ...XAIR_FX_RETURN_STRIPS,
]
