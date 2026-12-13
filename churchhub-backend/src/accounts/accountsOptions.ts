import type { BetterAuthOptions } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { emailOTP } from 'better-auth/plugins'
import { appleClientSecret } from '../sync/apple/appleClientSecret'
import type { SyncStore } from '../sync/state/ChurchState'
import { createCodeStorage } from './createCodeStorage'
import { createMemoryTtlStore } from './createMemoryTtlStore'
import { googleRedirectUri } from './googleCallback'
import { rememberUsedLogin } from './justUsedLogin'
import { CODE_RATE_LIMITS, CODE_SECONDS, CODE_SIGN_IN_PATH, CODE_TRIES, SEND_CODE_PATH } from './email/codeRules'
import { guardCodeRequest } from './email/guardCodeRequest'
import { guardCodeTry } from './email/guardCodeTry'
import { sendCodeEmail } from './email/sendCodeEmail'
import { refuseClosedRoute } from './openRoutes'
import type { AccountsSettings } from './readAccountsSettings'
import { refuseUnverifiedEmail } from './refuseUnverifiedEmail'
import { stampSession } from './stampSession'
import { CLIENT_IP_HEADER } from '../utils/requestIp'

/** A session lasts 30 days from the sign-in, as the web sessions before it. */
export const SESSION_SECONDS = 30 * 24 * 60 * 60
/** Apple takes a client secret for six months at most; instances are rebuilt sooner (accountsFor). */
export const APPLE_CLIENT_SECRET_LIFETIME = '180d'

/**
 * better-auth's options, stateless: no database (its user and account rows
 * live in memory and are thrown away; the account is the verified email),
 * the session in an encrypted cookie (JWE) that lasts as long as the
 * session itself, so it never needs refreshing (better-auth turns
 * refreshCache off anyway once there is a secondary storage), stamped
 * with its account's generation, the OAuth state in a cookie (SameSite=None on https, so
 * Apple's cross-site form post carries it), the email codes in the bucket
 * (6 digits, hashed, 10 minutes, 5 tries; each one's slot taken in the
 * day's ledger first, each try counted in the bucket first, both limited
 * per network address too). Only verified emails sign in or join an account.
 */
export function accountsOptions(
  settings: AccountsSettings,
  secret: string,
  store: SyncStore,
  base: string,
  googleCallback: string
): BetterAuthOptions {
  const secure = base.startsWith('https://')
  const { google, apple, email } = settings
  return {
    appName: 'Church Hub',
    // A base with a path (`…/api`) would make better-auth drop basePath: name it in full.
    baseURL: `${base}/accounts`,
    basePath: '/accounts',
    secret,
    trustedOrigins: settings.trustedOrigins,
    secondaryStorage: createCodeStorage(store, createMemoryTtlStore()),
    session: {
      expiresIn: SESSION_SECONDS,
      // A session ends a fixed time after its sign-in, never extended by use.
      disableSessionRefresh: true,
      additionalFields: {
        provider: { type: 'string', input: false },
        subject: { type: 'string', input: false },
        generation: { type: 'number', input: false },
        pcFlow: { type: 'boolean', input: false },
      },
      cookieCache: { enabled: true, strategy: 'jwe', maxAge: SESSION_SECONDS },
    },
    account: {
      storeStateStrategy: 'cookie',
      storeAccountCookie: true,
      accountLinking: {
        enabled: true,
        trustedProviders: [],
        allowDifferentEmails: false,
        requireLocalEmailVerified: true,
        updateUserInfoOnLink: false,
      },
    },
    user: { validateUserInfo: refuseUnverifiedEmail },
    socialProviders: {
      ...(google && {
        google: {
          clientId: google.clientId,
          clientSecret: google.clientSecret,
          redirectURI: googleCallback,
          authorizationEndpoint: google.authUrl,
          disableDefaultScope: true,
          scope: ['openid', 'email'],
          prompt: 'select_account',
        },
      }),
      ...(apple && {
        apple: async () => ({
          clientId: apple.servicesId,
          clientSecret: await appleClientSecret(
            apple,
            apple.servicesId,
            APPLE_CLIENT_SECRET_LIFETIME
          ),
          appBundleIdentifier: apple.bundleId ?? undefined,
          authorizationEndpoint: apple.authUrl,
          disableDefaultScope: true,
          scope: ['email'],
        }),
      }),
    },
    databaseHooks: {
      // The login a provider's callback writes is the one its session names (stampSession).
      account: {
        create: { before: async (account, ctx) => rememberUsedLogin(ctx, account) },
        update: { after: async (account, ctx) => rememberUsedLogin(ctx, account) },
      },
      session: {
        create: {
          before: async (session, ctx) => ({
            data: { ...session, ...(await stampSession(store, session, ctx)) },
          }),
        },
      },
    },
    plugins: email
      ? [
          emailOTP({
            otpLength: 6,
            expiresIn: CODE_SECONDS,
            allowedAttempts: CODE_TRIES,
            storeOTP: 'hashed',
            sendVerificationOTP: sendCodeEmail(email, store),
          }),
        ]
      : [],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        refuseClosedRoute(ctx)
        if (email && ctx.path === SEND_CODE_PATH) return guardCodeRequest(ctx, store, email)
        if (email && ctx.path === CODE_SIGN_IN_PATH) await guardCodeTry(ctx, store)
      }),
    },
    // Only the code routes have their own limits; the rest is better-auth's default.
    rateLimit: { enabled: true, storage: 'memory', customRules: CODE_RATE_LIMITS },
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix: 'church-hub',
      useSecureCookies: secure,
      // Only the base's own routes get the cookies (`/api` on the hub), not the web app's pages.
      defaultCookieAttributes: { path: new URL(base).pathname.replace(/\/+$/, '') || '/' },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      ...(secure && {
        cookies: { oauth_state: { attributes: { sameSite: 'none', secure: true } } },
      }),
    },
  }
}
