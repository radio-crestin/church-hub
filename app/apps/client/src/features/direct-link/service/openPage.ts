/**
 * Whether this page came from the church computer's own address, with no
 * encryption (features/direct-link): its data goes through the direct link,
 * but someone posing as the computer could have changed the page itself. So
 * its sign-in is one that never opens a terminal, and lives in its storage.
 */
let openPage = false

export const isOpenPage = (): boolean => openPage

export function setOpenPage(): void {
  openPage = true
}
