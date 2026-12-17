/** The token as Setup shows it: its prefix and a few dots, never the secret. */
export function maskToken(token: string): string {
  return `${token.slice(0, 4)}••••••••`
}
