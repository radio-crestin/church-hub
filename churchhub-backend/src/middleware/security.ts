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
 * Creates CORS middleware with dynamic origin validation.
 */
export function createCorsMiddleware(): MiddlewareHandler<{
  Bindings: Bindings
}> {
  return cors({
    origin: (origin, c) => {
      const allowedOrigins = c.env.ALLOWED_ORIGINS?.split(',').map((o: string) =>
        o.trim()
      )
      if (allowedOrigins?.includes(origin)) {
        return origin
      }
      return null
    },
    // PUT, DELETE and Authorization: the cloud sync routes, called by phones
    // from the public page (T-168) with a device token.
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 86400,
  })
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
