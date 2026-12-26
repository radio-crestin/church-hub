export interface ReportedSuite {
  file: string
  specs?: { tests: unknown[] }[]
  suites?: ReportedSuite[]
}

const countTests = (suite: ReportedSuite): number =>
  (suite.specs ?? []).reduce((sum, spec) => sum + spec.tests.length, 0) +
  (suite.suites ?? []).reduce((sum, inner) => sum + countTests(inner), 0)

/** Each spec file of a Playwright JSON report, with its number of tests over all projects. */
export function testsPerFile(report: {
  suites: ReportedSuite[]
}): Map<string, number> {
  const tests = new Map<string, number>()
  for (const suite of report.suites) {
    const file = suite.file.split('\\').join('/')
    tests.set(file, (tests.get(file) ?? 0) + countTests(suite))
  }
  return tests
}
