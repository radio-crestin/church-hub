/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Stops, exit code 1, unless GitHub's full tests (test.yml) passed on exactly
 * the files of a version's tag, and says why and how to run them. A version
 * is published as a pre-release without waiting for them; nothing offers it
 * to churches before this passes:
 *   - `scripts/release.sh promote` runs it first;
 *   - guard-latest.yml runs it on a version marked Latest on GitHub's page;
 *   - build-release.yml, once a version is published, starts the tests unless
 *     this passes already.
 *
 * Usage: bun app/scripts/release/requireTested.ts v0.1.130
 *
 * The same files, by the git tree, not the same commit: a release branch is
 * tested before its merge, and its one commit on main has the same tree. The
 * same tree means the same tests too, as test.yml and the specs are files of
 * it, and test.yml has no input that leaves any out. The run's own jobs are
 * read all the same (testedEverywhere.ts).
 */
import { execFileSync } from 'node:child_process'

import { RELEASE_REPO } from './releaseBuildEnv'
import { type TestJob, testedEverywhere } from './testedEverywhere'

interface Run {
  id: number
  path: string
  html_url: string
  event: string
  status: string
  conclusion: string | null
  head_commit: { tree_id: string } | null
  head_repository: { full_name: string } | null
}

/** Every page of an answer of GitHub's API. */
function api<T>(path: string): T[] {
  return JSON.parse(
    execFileSync(
      'gh',
      ['api', '--paginate', '--slurp', `repos/${RELEASE_REPO}/${path}`],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
        timeout: 60_000,
        maxBuffer: 256 * 1024 * 1024,
      },
    ),
  )
}

const passedWhole = ({ id, status, conclusion }: Run) =>
  status === 'completed' &&
  conclusion === 'success' &&
  testedEverywhere(
    api<{ jobs: TestJob[] }>(
      `actions/runs/${id}/jobs?filter=latest&per_page=100`,
    ).flatMap(({ jobs }) => jobs),
  )

/** Why the runs on a version's files, newest first, don't prove it. */
function whyNot([newest]: Run[]): string {
  if (!newest) return 'never ran on exactly its files'
  return newest.status === 'completed'
    ? `did not all pass on its files: ${newest.html_url}`
    : `are still running on its files: ${newest.html_url}`
}

const tag = process.argv[2] ?? ''
if (!/^v\d+\.\d+\.\d+$/.test(tag))
  throw new Error('Usage: requireTested.ts v<x.y.z>')

// The tag as GitHub has it: the one here may be missing, or older.
const [tagged] = api<{ commit: { tree: { sha: string } } }>(
  `commits/tags/${tag}`,
)
const runs = api<{ workflow_runs: Run[] }>(
  'actions/workflows/test.yml/runs?event=workflow_dispatch&per_page=100',
)
  .flatMap(({ workflow_runs }) => workflow_runs)
  .filter(
    (run) =>
      run.path === '.github/workflows/test.yml' &&
      run.event === 'workflow_dispatch' &&
      run.head_repository?.full_name === RELEASE_REPO &&
      run.head_commit?.tree_id === tagged.commit.tree.sha,
  )
const tested = runs.find(passedWhole)

if (tested) {
  console.log(`${tag} passed GitHub's full tests: ${tested.html_url}`)
} else {
  console.error(`error: GitHub's full tests ${whyNot(runs)}
${tag} can't be offered to churches before they pass. To run them (about an hour):
  gh workflow run test.yml --repo ${RELEASE_REPO} --ref ${tag}
or, on https://github.com/${RELEASE_REPO}/actions/workflows/test.yml, "Run workflow" with the tag ${tag}.`)
  process.exitCode = 1
}
