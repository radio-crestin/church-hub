export interface ReportedTest {
  results: { status?: string }[]
}

export interface ReportedSuite {
  file: string
  specs?: { tests: ReportedTest[] }[]
  suites?: ReportedSuite[]
}

type Counts = (test: ReportedTest) => boolean

const countTests = (suite: ReportedSuite, counts: Counts): number =>
  (suite.specs ?? []).reduce(
    (sum, spec) => sum + spec.tests.filter(counts).length,
    0,
  ) +
  (suite.suites ?? []).reduce(
    (sum, inner) => sum + countTests(inner, counts),
    0,
  )

/** Whether a test came to its end: passed, failed or skipped on purpose, not cut off or never started. */
export const cameToItsEnd: Counts = ({ results }) =>
  results.length > 0 && results.at(-1)?.status !== 'interrupted'

/**
 * Each spec file of a Playwright JSON report, with its number of tests over
 * all projects: every one the report names, or those that `counts`.
 */
export function testsPerFile(
  report: { suites: ReportedSuite[] },
  counts: Counts = () => true,
): Map<string, number> {
  const tests = new Map<string, number>()
  for (const suite of report.suites) {
    const file = suite.file.split('\\').join('/')
    tests.set(file, (tests.get(file) ?? 0) + countTests(suite, counts))
  }
  return tests
}
