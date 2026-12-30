#!/usr/bin/env bun
/**
 * Prints the id of a green run of the pre-release tests (test.yml) on exactly
 * the files of this checkout, or nothing when there is none: a release branch
 * is tested before it is merged, and its one commit on main then has the same
 * tree. build-release.yml tests the tag only when this finds nothing.
 *
 *   GH_TOKEN=... bun app/scripts/release/findTestedRun.ts <owner/repo>
 *
 * The same tree means the same tests too: test.yml and the specs are files of
 * it, and test.yml has no input that leaves any out. The run's own jobs are
 * read all the same (testedEverywhere.ts).
 */
import { execFileSync } from 'node:child_process'

import { type TestJob, testedEverywhere } from './testedEverywhere'

/** Machines, browsers and services move on: an older pass is no proof. */
const MAX_AGE_DAYS = 3

interface Run {
  id: number
  path: string
  head_sha: string
  event: string
  status: string
  conclusion: string | null
  created_at: string
  head_repository: { full_name: string } | null
}

const repo = process.argv[2]
if (!repo) throw new Error('usage: findTestedRun.ts <owner/repo>')

const api = (path: string) =>
  JSON.parse(
    execFileSync('gh', ['api', `repos/${repo}/${path}`], {
      encoding: 'utf8',
      timeout: 60_000,
      maxBuffer: 64 * 1024 * 1024,
    }),
  )

const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], {
  cwd: import.meta.dir,
  encoding: 'utf8',
  timeout: 10_000,
}).trim()
const oldest = Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000

const { workflow_runs: runs } = api(
  'actions/workflows/test.yml/runs?event=workflow_dispatch&status=success&per_page=100',
) as { workflow_runs: Run[] }
const tested = runs.find(
  (run) =>
    run.path === '.github/workflows/test.yml' &&
    run.event === 'workflow_dispatch' &&
    run.status === 'completed' &&
    run.conclusion === 'success' &&
    run.head_repository?.full_name === repo &&
    Date.parse(run.created_at) >= oldest &&
    api(`git/commits/${run.head_sha}`).tree.sha === tree &&
    testedEverywhere(
      api(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`)
        .jobs as TestJob[],
    ),
)

if (tested) process.stdout.write(`${tested.id}\n`)
