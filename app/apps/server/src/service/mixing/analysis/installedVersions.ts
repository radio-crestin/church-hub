import { runStep } from './runStep'

/** The env's packages → versions (`uv pip list`). */
export async function installedVersions(
  uv: string,
  python: string,
  env: NodeJS.ProcessEnv,
  log: string,
): Promise<Record<string, string>> {
  const out = await runStep(
    uv,
    ['pip', 'list', '--python', python, '--format', 'json'],
    { env, log },
  )
  const listed = JSON.parse(out) as { name: string; version: string }[]
  return Object.fromEntries(
    listed.map((p) => [p.name.toLowerCase(), p.version]),
  )
}
