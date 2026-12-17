/** The Music page shows the player in full, so the smaller ones stay off it. */
export function isMusicPage(pathname: string): boolean {
  return pathname === '/music' || pathname.startsWith('/music/')
}
