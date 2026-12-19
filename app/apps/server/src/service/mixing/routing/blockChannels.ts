/** "9-16" → [9, 10, …, 16] */
export function blockChannels(block: string): number[] {
  const [first = 1, last = 0] = block.split('-').map(Number)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
}
