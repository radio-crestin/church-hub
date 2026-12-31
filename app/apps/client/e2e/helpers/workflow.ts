import { execFileSync } from 'node:child_process'

import { REPO_ROOT } from '../../scripts/test-run/repoPaths'

interface WorkflowStep {
  id?: string
  name?: string
  if?: string
  uses?: string
  run?: string
  'continue-on-error'?: boolean
}

interface WorkflowJob {
  if: string
  needs?: string[]
  uses?: string
  steps: WorkflowStep[]
  strategy: {
    matrix: { include: { os: string; parts: string; e2e: boolean }[] }
  }
  'continue-on-error'?: boolean
}

/** What GitHub is told to run, read from .github/workflows (Bun has the YAML reader). */
export function readWorkflow(file: string): {
  on: Record<string, { types?: string[] } | null>
  jobs: Record<string, WorkflowJob>
} {
  return readYaml(`workflows/${file}`)
}

/** The steps of one of the project's own actions, read from .github/actions. */
export function readActionSteps(name: string): WorkflowStep[] {
  return readYaml(`actions/${name}/action.yml`).runs.steps
}

function readYaml(file: string) {
  const script =
    'process.stdout.write(JSON.stringify(Bun.YAML.parse(await Bun.file(process.argv[1]).text())))'
  return JSON.parse(
    execFileSync('bun', ['-e', script, `${REPO_ROOT}.github/${file}`], {
      encoding: 'utf8',
      timeout: 30_000,
    }),
  )
}
