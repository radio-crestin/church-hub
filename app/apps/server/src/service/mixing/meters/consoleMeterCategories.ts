/**
 * The console's other meters (an X Air's /meters/2, 3, 5, 7, 8), by the
 * category its banks give each reading: inputs and USB returns, effects in
 * and out, outputs, the automixer's gains, DCAs. Mixer › More › All meters draws
 * them; streamed as the `console` meter set.
 */
export const CONSOLE_METER_CATEGORIES = [
  'console_in',
  'console_fx',
  'console_out',
  'console_automix',
  'console_dca',
] as const
