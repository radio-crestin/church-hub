import { randomBytes } from 'node:crypto'
import { readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'

import { withIniValues } from './iniSection'
import { INI_SECTION, readObsServer } from './readObsServer'
import type { ObsServer, ObsServerFile } from './types'

/**
 * Switches on the WebSocket server of this computer's OBS, always with a password: the one OBS made for itself, or a
 * new one. OBS must be closed: it reads the file as it starts, and an older one writes it over as it closes.
 */
export function switchOnObsServer(file: ObsServerFile): ObsServer {
  const { port, password: saved } = readObsServer(file)
  const password = saved || randomBytes(16).toString('base64url')
  const text = readFileSync(file.path, 'utf8')
  const next =
    file.kind === 'json'
      ? JSON.stringify(
          {
            ...(JSON.parse(text) as object),
            first_load: false,
            server_enabled: true,
            auth_required: true,
            server_port: port,
            server_password: password,
          },
          null,
          4,
        )
      : withIniValues(text, INI_SECTION, {
          FirstLoad: 'false',
          ServerEnabled: 'true',
          AuthRequired: 'true',
          ServerPort: String(port),
          ServerPassword: password,
        })
  // Whole or not at all: OBS's other settings are in the same file.
  const path = realpathSync(file.path)
  const written = `${path}.church-hub`
  writeFileSync(written, next)
  renameSync(written, path)
  return { enabled: true, port, password }
}
