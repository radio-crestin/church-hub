/** X32 /ch/NN/config/source: 0 off, 1-32 In, 33-38 Aux, 39-40 USB L/R, 41-48 FX returns, 49-64 Bus. */
export function x32SourceLabel(index: number): string {
  if (index === 0) return 'off'
  if (index <= 32) return `In ${index}`
  if (index <= 38) return `Aux ${index - 32}`
  if (index === 39) return 'USB L'
  if (index === 40) return 'USB R'
  if (index <= 48)
    return `FX ${Math.ceil((index - 40) / 2)}${index % 2 ? 'L' : 'R'}`
  return `Bus ${index - 48}`
}
