/** Channel numbers as read: "9", "9–10", "1–8, 17". */
export function numberList(numbers: number[]): string {
  const sorted = [...numbers].sort((a, b) => a - b)
  const runs: string[] = []
  let start = sorted[0]
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i] as number
    if (sorted[i + 1] === n + 1) continue
    runs.push(start === n ? `${n}` : `${start}–${n}`)
    start = sorted[i + 1]
  }
  return runs.join(', ')
}
