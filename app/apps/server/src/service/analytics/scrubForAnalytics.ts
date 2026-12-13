import { homedir, hostname, userInfo } from 'node:os'

import { type KnownSecrets, scrubSecrets, scrubSecretsIn } from './scrubSecrets'
import { createLogger } from '../../utils/logger'

const logger = createLogger('analytics')

let machine: KnownSecrets | undefined

/** This machine's home folder (it holds the OS user name), its name and its user's. */
function machineSecrets(): KnownSecrets {
  machine ??= readMachineSecrets()
  return machine
}

function readMachineSecrets(): KnownSecrets {
  const names = [hostname()]
  try {
    names.push(userInfo().username)
  } catch (error) {
    // No user entry for this process (a container's uid): its home still is.
    logger.warning(`No OS user name to scrub: ${error}`)
  }
  return { paths: [homedir()], names }
}

/** scrubSecrets, plus what only the server's machine knows. */
export function scrubForAnalytics(text: string): string {
  return scrubSecrets(text, machineSecrets())
}

/** The same scrub over every string in a JSON-like value. */
export function scrubValueForAnalytics<T>(value: T): T {
  return scrubSecretsIn(value, machineSecrets())
}
