/** What GitHub says of one job of a test run. */
export interface TestJob {
  name: string
  conclusion: string | null
}

/** The systems the e2e suite runs on. */
const E2E_SYSTEMS = ['ubuntu-latest', 'macos-latest', 'windows-latest']
/**
 * Jobs that are there, skipped. The first e2e part of a system also starts
 * the compiled sidecar, so only the Intel Mac, with no e2e, has a job for
 * that. GitHub may leave a skipped job's own name unfilled
 * (`E2E (${{ inputs.os }}, …`), so the caller's part says whose it is.
 */
const NOT_RUN = [
  /\(macos-15-intel\b.* \/ E2E \(/,
  /\((ubuntu|macos|windows)-latest\b.* \/ Release build smoke \(/,
]

/**
 * Whether these jobs, all of a run of test.yml, are the whole suite, passed:
 * every e2e part of every system (`E2E (<system>, 2/4)`), the compiled
 * sidecar's start on the Intel Mac, the kept unit tests. A part that failed,
 * was skipped or never got a machine, or a system that is missing, makes it
 * false.
 */
export function testedEverywhere(jobs: TestJob[]): boolean {
  // A job of a called workflow is named after its caller too: `system (…) / E2E (…)`.
  const named = jobs.map(({ name, conclusion }) => ({
    name: name.split(' / ').at(-1) as string,
    conclusion,
  }))
  const passed = new Set(
    named.filter((job) => job.conclusion === 'success').map((job) => job.name),
  )
  const nothingElse = jobs.every(
    ({ name, conclusion }) =>
      conclusion === 'success' ||
      (conclusion === 'skipped' && NOT_RUN.some((job) => job.test(name))),
  )
  const everyPart = E2E_SYSTEMS.every((system) => {
    const total = [...passed]
      .map((name) => name.match(/^E2E \(([\w-]+), \d+\/(\d+)\)$/))
      .find((match) => match?.[1] === system)?.[2]
    return (
      total !== undefined &&
      Array.from({ length: Number(total) }, (_, i) => i + 1).every((part) =>
        passed.has(`E2E (${system}, ${part}/${total})`),
      )
    )
  })
  return (
    nothingElse &&
    everyPart &&
    passed.has('Release build smoke (macos-15-intel)') &&
    passed.has('Kept unit tests (sync merge, backend)')
  )
}
