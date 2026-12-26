import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import type { MiddlewareHandler } from 'hono'
import type { Bindings } from '../types'
import { refuseFraming } from './refuseFraming'
import { shareMediaAcrossOrigins } from './shareMediaAcrossOrigins'

/**
 * Creates security middleware array for the Hono app: its pages shown in
 * no frame (X-Frame-Options and CSP frame-ancestors), nothing sniffed.
 */
export function createSecurityMiddleware(): MiddlewareHandler<{
  Bindings: Bindings
}>[] {
  return [
    shareMediaAcrossOrigins(),
    secureHeaders({
      xFrameOptions: 'DENY',
      xContentTypeOptions: 'nosniff',
      referrerPolicy: 'strict-origin-when-cross-origin',
      strictTransportSecurity: 'max-age=31536000; includeSubDomains',
    }),
    refuseFraming(),
  ]
}

/**
 * The phone app's pages (Tauri's, on iOS and Android): the church's server
 * in the phone syncs from there with its device token. No cookie goes with
 * its requests, and none of the sign-ins that look at the origin take it.
 */
const PHONE_APP_ORIGINS = ['tauri://localhost', 'http://tauri.localhost']

// PUT, DELETE and Authorization: the cloud sync routes, called by phones
// from the public page (T-168) with a device token.
const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
const HEADERS = ['Content-Type', 'Authorization']
const DAY_SECONDS = 86400

/**
 * Creates CORS middleware with dynamic origin validation.
 */
export function createCorsMiddleware(): MiddlewareHandler<{
  Bindings: Bindings
}> {
  const forPhoneApp = cors({
    origin: PHONE_APP_ORIGINS,
    allowMethods: METHODS,
    // As its sync client writes (syncServiceRequest): bodies gzipped, the
    // church named; and what it reads of the answers.
    allowHeaders: [...HEADERS, 'Content-Encoding', 'X-Church-Hub-Church'],
    exposeHeaders: ['Accept-Encoding', 'X-Sync-Entity-Types'],
    maxAge: DAY_SECONDS,
  })
  const forWebApps = cors({
    origin: (origin, c) => {
      const allowedOrigins = c.env.ALLOWED_ORIGINS?.split(',').map((o: string) =>
        o.trim()
      )
      if (allowedOrigins?.includes(origin)) {
        return origin
      }
      return null
    },
    allowMethods: METHODS,
    allowHeaders: HEADERS,
    credentials: true,
    maxAge: DAY_SECONDS,
  })
  return (c, next) => {
    const fromPhoneApp = PHONE_APP_ORIGINS.includes(c.req.header('Origin') ?? '')
    return (fromPhoneApp ? forPhoneApp : forWebApps)(c, next)
  }
}

/**
 * Validates that an origin is in the allowed list.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  allowedOrigins: string | undefined
): boolean {
  if (!origin || !allowedOrigins) return false
  const origins = allowedOrigins.split(',').map((o) => o.trim())
  return origins.includes(origin)
}
