/** Where a frequency sits across the EQ curve's 20 Hz – 20 kHz log axis, in percent. */
export function axisPercent(hz: number): number {
  return (Math.log(hz / 20) / Math.log(1000)) * 100
}
