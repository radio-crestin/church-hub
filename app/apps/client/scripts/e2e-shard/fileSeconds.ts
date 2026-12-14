interface ReportSuite {
  file: string
  specs?: { tests: { results: { duration: number }[] }[] }[]
  suites?: ReportSuite[]
}

const suiteMs = (suite: ReportSuite): number =>
  (suite.specs ?? [])
    .flatMap((spec) => spec.tests.flatMap((test) => test.results))
    .reduce((sum, result) => sum + result.duration, 0) +
  (suite.suites ?? []).reduce((sum, inner) => sum + suiteMs(inner), 0)

/**
 * The seconds each spec file took in a Playwright JSON report, every
 * project and retry included: what it costs its shard.
 */
export function fileSeconds(report: { suites: ReportSuite[] }) {
  const seconds = new Map<string, number>()
  for (const suite of report.suites) {
    if (suite.file.endsWith('.setup.ts')) continue
    const file = suite.file.split('\\').join('/')
    seconds.set(file, (seconds.get(file) ?? 0) + suiteMs(suite) / 1000)
  }
  return seconds
}
