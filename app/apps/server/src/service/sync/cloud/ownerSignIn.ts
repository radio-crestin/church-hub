import { randomBytes } from 'node:crypto'

import { saveChurchProfile } from './church-profile/saveChurchProfile'
import type { ChurchProfileInput } from './church-profile/types'
import { claimCloudChurch } from './claimCloudChurch'
import { connectCloudSync } from './connectCloudSync'
import { ownerServiceUrl } from './ownerServiceUrl'
import { readTicketEmail, setOwnerSession } from './ownerSession'
import type { SignInProvider } from './ownerSignInProviders'
import { createLogger } from '../../../utils/logger'
import { getServerPort } from '../../../utils/serverPort'
import { toErrorMessage } from '../../../utils/toErrorMessage'
import { backendUrl } from '../../backend'
import { canLinkCloudBackup } from '../../backup/cloud/canLinkCloudBackup'
import { createBackupVerifier } from '../../backup/cloud/createBackupVerifier'
import { openCloudBackupSession } from '../../backup/cloud/openCloudBackupSession'

const logger = createLogger('sync')

/**
 * Why the owner signs in: turn cloud sync on as the owner, claim this guest
 * church, or manage (recover, revoke all, transfer) their churches.
 */
export type OwnerSignInIntent = 'connect' | 'claim' | 'manage'

const CALLBACK_PATH = '/api/sync/cloud/owner/callback'
/** A sign-in left unfinished this long is forgotten. */
const PENDING_MAX_AGE_MS = 10 * 60 * 1000

interface PendingSignIn {
  intent: OwnerSignInIntent
  serviceUrl: string
  /** Kept when the sign-in also signs this PC in to cloud backup. */
  backupVerifier: string | null
  /** The church's name, city and country, given with the sign-in. */
  profile: ChurchProfileInput | null
  /** The local user who started it (null: the PC's own window). */
  startedBy: number | null
  createdAt: number
}

/** Sign-ins this PC started, by nonce: only these are accepted back. */
const pending = new Map<string, PendingSignIn>()

/**
 * Starts the Church Hub Cloud sign-in (the owner's sign-in with Google, or
 * with Apple) through the sync service: a nonce only this PC knows rides along and must come
 * back, so a ticket arriving at the local callback from a sign-in someone
 * else started is refused. When `linkCloudBackup` allows it and this PC
 * isn't signed in to cloud backup yet, the hash of a verifier kept here
 * rides along too, and the same sign-in brings back a backup grant.
 */
export async function startOwnerSignIn(
  intent: OwnerSignInIntent,
  serviceUrl?: string,
  {
    linkCloudBackup = false,
    profile = null,
    startedBy = null,
    provider = 'google',
  }: {
    linkCloudBackup?: boolean
    profile?: ChurchProfileInput | null
    startedBy?: number | null
    provider?: SignInProvider
  } = {},
): Promise<{ authUrl: string }> {
  const base = await ownerServiceUrl(serviceUrl)
  const nonce = randomBytes(24).toString('base64url')
  const now = Date.now()
  for (const [key, entry] of pending) {
    if (now - entry.createdAt > PENDING_MAX_AGE_MS) pending.delete(key)
  }
  const backup =
    linkCloudBackup && canLinkCloudBackup(base) ? createBackupVerifier() : null
  pending.set(nonce, {
    intent,
    serviceUrl: base,
    backupVerifier: backup?.verifier ?? null,
    profile,
    startedBy,
    createdAt: now,
  })

  const url = backendUrl('/sync/owner/sign-in', base)
  url.searchParams.set(
    'returnUrl',
    `http://localhost:${getServerPort()}${CALLBACK_PATH}`,
  )
  url.searchParams.set('nonce', nonce)
  if (backup) url.searchParams.set('backupChallenge', backup.challenge)
  // Released services know Google only, and take it when none is named.
  if (provider !== 'google') url.searchParams.set('provider', provider)
  return { authUrl: url.toString() }
}

/**
 * Signs this PC in to cloud backup with the grant the sign-in brought.
 * Cloud sync's sign-in stands without it, so a failure is logged and the
 * Church Hub Cloud card offers the backup sign-in again.
 */
async function signInToCloudBackup(entry: PendingSignIn, grant: string | null) {
  if (!entry.backupVerifier || !grant) return
  try {
    await openCloudBackupSession(entry.serviceUrl, grant, entry.backupVerifier)
  } catch (error) {
    logger.error(
      `Church Hub Cloud: cloud backup sign-in failed: ${toErrorMessage(error)}`,
    )
  }
}

/**
 * Names the church with the profile given at the sign-in, once it is
 * connected and owned. The sign-in stands without it: a failure is logged
 * and the Church Hub Cloud page asks for the name again.
 */
async function nameChurch(profile: ChurchProfileInput | null, ticket: string) {
  if (!profile) return
  try {
    await saveChurchProfile(profile, ticket)
  } catch (error) {
    logger.error(
      `Church Hub Cloud: naming the church failed: ${toErrorMessage(error)}`,
    )
  }
}

/**
 * The sign-in's return to this PC: checks the nonce, keeps the owner's
 * session, signs in to cloud backup when it brought a grant, and does what
 * the sign-in was for. Returns the account, or throws the reason it was
 * refused.
 */
export async function completeOwnerSignIn(query: {
  nonce: string | null
  ticket: string | null
  expiresAt: string | null
  grant: string | null
  error: string | null
}): Promise<{ email: string; intent: OwnerSignInIntent }> {
  const entry = query.nonce ? pending.get(query.nonce) : undefined
  if (!entry || Date.now() - entry.createdAt > PENDING_MAX_AGE_MS) {
    throw new Error('unknown_sign_in')
  }
  pending.delete(query.nonce as string)
  if (query.error) throw new Error(query.error)
  const ticket = query.ticket ?? ''
  const email = readTicketEmail(ticket)
  const expiresAt = Number(query.expiresAt)
  if (!email || !Number.isFinite(expiresAt)) throw new Error('invalid_ticket')

  try {
    // Before cloud sync's step, so cloud backup is on by the time the app
    // sees cloud sync turned on.
    await signInToCloudBackup(entry, query.grant)
    if (entry.intent === 'connect') {
      await connectCloudSync(entry.serviceUrl, ticket)
    } else if (entry.intent === 'claim') {
      await claimCloudChurch(ticket)
    }
    await nameChurch(entry.profile, ticket)
  } finally {
    // Last, so the app sees the owner signed in once all of it is done
    // (the church named too), and also when a step failed.
    setOwnerSession({
      ticket,
      serviceUrl: entry.serviceUrl,
      email,
      expiresAt,
      signedInBy: entry.startedBy,
    })
  }
  return { email, intent: entry.intent }
}
