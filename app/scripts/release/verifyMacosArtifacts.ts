/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * What Gatekeeper will say on a church's Mac, asked before anything is
 * uploaded: the .app signed, notarized and stapled, the DMG too. Prints each
 * tool's answer and stops on the first one that is not an acceptance. A build
 * that is not notarized (--no-notarize) is checked for its signature only.
 */
import { spawnSync } from 'node:child_process'

const NOTARIZED = /accepted[\s\S]*source=Notarized Developer ID/
const STAPLED = /The validate action worked/

function expectOutput(command: string, args: string[], expected: RegExp) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 300_000,
  })
  const output = `${result.stdout}${result.stderr}`.trim()
  console.log(`$ ${command} ${args.join(' ')}\n${output}`)
  if (result.status !== 0 || !expected.test(output))
    throw new Error(`${command} ${args.join(' ')} did not pass`)
}

export function verifyMacosArtifacts(
  app: string,
  dmg: string,
  notarized: boolean,
): void {
  expectOutput(
    'codesign',
    ['--verify', '--deep', '--strict', '--verbose=2', app],
    /satisfies its Designated Requirement/,
  )
  if (!notarized) return
  expectOutput(
    'spctl',
    ['--assess', '--type', 'execute', '-vv', app],
    NOTARIZED,
  )
  expectOutput('xcrun', ['stapler', 'validate', app], STAPLED)
  expectOutput(
    'spctl',
    ['-a', '-t', 'open', '--context', 'context:primary-signature', '-vv', dmg],
    NOTARIZED,
  )
  expectOutput('xcrun', ['stapler', 'validate', dmg], STAPLED)
}
