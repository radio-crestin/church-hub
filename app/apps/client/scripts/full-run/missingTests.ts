export interface MissingTests {
  file: string
  ran: number
  expected: number
}

/** The spec files whose results hold fewer tests than the suite lists for them. */
export function missingTests(
  listed: ReadonlyMap<string, number>,
  reported: ReadonlyMap<string, number>,
): MissingTests[] {
  return [...listed]
    .map(([file, expected]) => ({
      file,
      expected,
      ran: reported.get(file) ?? 0,
    }))
    .filter(({ ran, expected }) => ran < expected)
}
