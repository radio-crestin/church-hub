import type { Database } from 'bun:sqlite'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { readChatKeyRing } from '../chat-keys/readChatKeyRing'
import { writeChatKeyRing } from '../chat-keys/writeChatKeyRing'
import { importDatabase } from '../database'
import { dismissResetFeature } from '../secret-store/stored-secrets'

const logger = createLogger('backup')

/** A sealed token with its hash: its place is bound to that hash. */
interface SignIn {
  token: string
  tokenHash: string
}

interface SignIns {
  /** By user uuid (the same across a church's computers). */
  users: Map<string, SignIn>
  /** The system token, by name. */
  sessions: Map<string, SignIn>
}

function readSignIns(db: Database): SignIns {
  const users = db
    .query<{ uuid: string } & SignIn, []>(
      "SELECT uuid, token, token_hash AS tokenHash FROM users WHERE uuid != '' AND token != ''",
    )
    .all()
  const sessions = db
    .query<{ name: string } & SignIn, []>(
      'SELECT name, session_token AS token, session_token_hash AS tokenHash FROM app_sessions',
    )
    .all()
  return {
    users: new Map(users.map(({ uuid, ...signIn }) => [uuid, signIn])),
    sessions: new Map(sessions.map(({ name, ...signIn }) => [name, signIn])),
  }
}

/**
 * Gives the restored users and system token the tokens they had here, so
 * phones and the desktop stay signed in. Returns whether every restored
 * user kept one.
 */
function putBackSignIns(db: Database, signIns: SignIns): boolean {
  const restored = db
    .query<{ uuid: string }, []>('SELECT uuid FROM users')
    .all()
  db.transaction(() => {
    for (const [uuid, { token, tokenHash }] of signIns.users) {
      db.run('UPDATE users SET token = ?, token_hash = ? WHERE uuid = ?', [
        token,
        tokenHash,
        uuid,
      ])
    }
    for (const [name, { token, tokenHash }] of signIns.sessions) {
      db.run(
        'UPDATE app_sessions SET session_token = ?, session_token_hash = ? WHERE name = ?',
        [token, tokenHash, name],
      )
    }
  })()
  return restored.every(({ uuid }) => signIns.users.has(uuid))
}

/**
 * Restores a cloud or Google Drive backup, which holds no sign-in or key
 * (withoutSecrets), keeping this computer's own: each user and the system
 * token keep the token they have here. A user only the backup knows gets a
 * new one (stripTokens), and its phones sign in again. The chat key ring
 * stays too: with a new one, every paired device would find a PC holding
 * none of its keys and ask to take them (ChatKeysConfirm), as if this PC
 * had been reinstalled.
 */
export async function importKeepingSignIns(
  path: string,
  onCopied: (done: number, total: number) => void,
) {
  const signIns = readSignIns(getRawDatabase())
  const chatKeys = readChatKeyRing()
  const result = await importDatabase(path, onCopied)
  if (!result.success) return result
  try {
    if (putBackSignIns(getRawDatabase(), signIns)) dismissResetFeature('users')
  } catch (error) {
    // The restore stands; the users it covers sign in again instead.
    logger.error(`Could not keep this computer's sign-ins: ${error}`)
  }
  if (chatKeys.length > 0) writeChatKeyRing(chatKeys)
  return result
}
