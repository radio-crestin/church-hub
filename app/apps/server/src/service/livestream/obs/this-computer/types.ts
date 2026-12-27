/** OBS's own connection for programs like Church Hub (its WebSocket server), as OBS saved it on this computer. */
export interface ObsServer {
  /** Off in every OBS until someone switches it on. */
  enabled: boolean
  port: number
  /** What it asks for; empty when it asks for none. */
  password: string
}

/** The file OBS keeps it in: `config.json` of its WebSocket plug-in (5.5 on), or a section of `global.ini`. */
export interface ObsServerFile {
  path: string
  kind: 'json' | 'ini'
}

/**
 * What is missing before OBS and Church Hub can talk: OBS closed (its connection is off, and OBS reads that only as it
 * starts), OBS opened, OBS said where it is (none was ever opened on this computer), or a moment (OBS is starting).
 */
export type ObsNeeds = 'close_obs' | 'open_obs' | 'find_obs' | 'wait'
