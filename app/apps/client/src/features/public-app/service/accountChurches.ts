/**
 * The signed-in account's churches as last listed (their ids), kept in
 * this browser: the sidebar knows whether there is another church to
 * switch to without asking the backend while the app starts.
 */
const KEY = 'church-hub-account-churches'

export function rememberAccountChurches(churchIds: string[]): void {
  localStorage.setItem(KEY, JSON.stringify(churchIds))
}

export function rememberedAccountChurches(): string[] {
  return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
}

/** Signed out: the account's churches are no longer this browser's to offer. */
export function forgetAccountChurches(): void {
  localStorage.removeItem(KEY)
}
