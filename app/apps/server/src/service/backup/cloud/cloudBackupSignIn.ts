import { randomBytes } from 'node:crypto'

import { CloudBackupError } from './CloudBackupError'
import { updateCloudBackupSchedule } from './cloudBackupSchedule'
import { createBackupVerifier } from './createBackupVerifier'
import { isCloudBackupAvailable } from './isCloudBackupAvailable'
import { openCloudBackupSession } from './openCloudBackupSession'
import { saveInBackground } from '../../../db/writeTurns'
import { getServerPort } from '../../../utils/serverPort'
import { backendUrl, getBackendBaseUrl } from '../../backend'

const CALLBACK_PATH = '/api/backup/cloud/callback'
/** A sign-in left unfinished this long is forgotten. */
const PENDING_MAX_AGE_MS = 10 * 60 * 1000

interface PendingSignIn {
  verifier: string
  serviceUrl: string
  /** Turns the automatic backups on with the sign-in. */
  automatic: boolean
  createdAt: number
}

/** Sign-ins this PC started, by nonce: only these are accepted back. */
const pending = new Map<string, PendingSignIn>()

/**
 * Starts the Google sign-in to cloud backup alone: for a church whose cloud
 * sync lives on another backend, so the Church Hub Cloud sign-in can't
 * bring backups along. The nonce lets this PC accept only its own sign-in
 * back; the verifier, whose hash rides along, never leaves this server.
 * `automatic`: once signed in, the automatic backups are on too.
 */
export function startCloudBackupSignIn(automatic = false): {
  authUrl: string
} {
  if (!isCloudBackupAvailable())
    throw new CloudBackupError('not_available', 409)
  const serviceUrl = getBackendBaseUrl()
  const nonce = randomBytes(24).toString('base64url')
  const { verifier, challenge } = createBackupVerifier()
  const now = Date.now()
  for (const [key, entry] of pending) {
    if (now - entry.createdAt > PENDING_MAX_AGE_MS) pending.delete(key)
  }
  pending.set(nonce, { verifier, serviceUrl, automatic, createdAt: now })

  const url = backendUrl('/backup/sign-in', serviceUrl)
  url.searchParams.set(
    'returnUrl',
    `http://localhost:${getServerPort()}${CALLBACK_PATH}`,
  )
  url.searchParams.set('nonce', nonce)
  url.searchParams.set('challenge', challenge)
  return { authUrl: url.toString() }
}

/**
 * The sign-in's return: checks the nonce, swaps the grant and the
 * verifier for a session and keeps it. Returns the account's email.
 */
export async function completeCloudBackupSignIn(query: {
  nonce: string | null
  grant: string | null
  error: string | null
}): Promise<string> {
  const entry = query.nonce ? pending.get(query.nonce) : undefined
  if (!entry || Date.now() - entry.createdAt > PENDING_MAX_AGE_MS) {
    throw new CloudBackupError('unknown_sign_in', 400)
  }
  pending.delete(query.nonce as string)
  if (query.error || !query.grant) {
    throw new CloudBackupError(
      /^[a-z_]{1,40}$/.test(query.error ?? '')
        ? (query.error as string)
        : 'sign_in_failed',
      400,
    )
  }
  const email = await openCloudBackupSession(
    entry.serviceUrl,
    query.grant,
    entry.verifier,
  )
  if (entry.automatic) {
    await saveInBackground(() =>
      updateCloudBackupSchedule({ autoBackupEnabled: true }),
    )
  }
  return email
}
