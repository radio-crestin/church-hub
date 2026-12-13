import type { Bindings } from '../../types'
import { isAppleConfigured } from '../apple/appleSettings'
import type { SignInProvider } from './accountSubject'

/** The providers this backend signs accounts in with, Apple first (Apple's guidelines put it first). */
export function signInProviders(env: Bindings): SignInProvider[] {
  return [
    ...(isAppleConfigured(env) ? (['apple'] as const) : []),
    ...(env.SYNC_SECRET && env.YOUTUBE_CLIENT_ID ? (['google'] as const) : []),
  ]
}
