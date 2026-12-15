/** Spaces, line breaks and the invisible characters chat apps add to a copied link. */
const NOT_IN_A_LINK = /[\s​-‍⁠﻿]/g

/**
 * A link as it was pasted or scanned, without what came along with it:
 * spaces and line breaks around it or inside it (a link has none), and
 * zero-width characters.
 */
export const pastedLink = (text: string): string =>
  text.replace(NOT_IN_A_LINK, '')
