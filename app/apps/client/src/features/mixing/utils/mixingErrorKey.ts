import { MixingRequestError } from '../service/MixingRequestError'

const KEY_BY_CODE: Record<string, string> = {
  listenFeedsLoop: 'listen.refused',
  noSoloSwitch: 'listen.noSoloSwitch',
  monitorConflicts: 'monitor.routeConflicted',
  monitorNeedsChoice: 'monitor.routeNeedsChoice',
  monitorAlready: 'monitor.routeAlready',
  noConsole: 'mixers.noConsole',
  mixerNotConnected: 'mixers.notConnected',
  configurationNamedDefault: 'mixers.namedDefault',
  proposalDecided: 'agents.proposals.decided',
  otherModel: 'agents.proposals.otherModel',
}

const KEY_BY_STATUS: Record<number, string> = {
  403: 'errors.noPermission',
  409: 'errors.notConnected',
  502: 'errors.consoleRefused',
}

/**
 * The `mixing` text that tells the operator why a request failed, in plain
 * words: by the refusal's code first, then by its HTTP status. Never the
 * server's English.
 */
export function mixingErrorKey(error: unknown): string {
  if (!(error instanceof MixingRequestError)) return 'errors.generic'
  return (
    (error.code && KEY_BY_CODE[error.code]) ??
    KEY_BY_STATUS[error.status] ??
    'errors.generic'
  )
}
