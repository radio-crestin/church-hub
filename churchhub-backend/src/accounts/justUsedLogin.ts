/** The login (a provider's account) a sign-in has just created or updated. */
export interface UsedLogin {
  providerId: string
  accountId: string
  refreshToken?: string | null
}

/** By better-auth's endpoint context: one request, one sign-in. */
const used = new WeakMap<object, UsedLogin>()

/**
 * Notes the login a provider's callback has just written (better-auth's
 * account hooks: create.before, update.after), so the session it makes
 * names that login (stampSession), never another linked to the same email.
 */
export function rememberUsedLogin(ctx: object | null, login: UsedLogin): void {
  if (ctx) used.set(ctx, login)
}

/** The login this request's sign-in used, if it wrote one. */
export const usedLogin = (ctx: object | null): UsedLogin | undefined => (ctx ? used.get(ctx) : undefined)
