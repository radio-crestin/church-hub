import { readFileSync } from 'node:fs'

import { readIniSection } from './iniSection'
import type { ObsServer, ObsServerFile } from './types'

const DEFAULT_PORT = 4455
export const INI_SECTION = 'OBSWebSocket'

interface Saved {
  enabled: unknown
  port: unknown
  authRequired: unknown
  password: unknown
}

function savedIn({ path, kind }: ObsServerFile): Saved {
  const text = readFileSync(path, 'utf8')
  if (kind === 'ini') {
    const ini = readIniSection(text, INI_SECTION)
    return {
      enabled: ini.ServerEnabled === 'true',
      port: ini.ServerPort,
      authRequired: ini.AuthRequired !== 'false',
      password: ini.ServerPassword,
    }
  }
  const json = JSON.parse(text) as Record<string, unknown>
  return {
    enabled: json.server_enabled,
    port: json.server_port,
    authRequired: json.auth_required,
    password: json.server_password,
  }
}

/** This computer's OBS's WebSocket server as saved. OBS asks for a password unless it was told not to. */
export function readObsServer(file: ObsServerFile): ObsServer {
  const { enabled, port, authRequired, password } = savedIn(file)
  return {
    enabled: enabled === true,
    port: Number(port) || DEFAULT_PORT,
    password:
      authRequired === false || typeof password !== 'string' ? '' : password,
  }
}
