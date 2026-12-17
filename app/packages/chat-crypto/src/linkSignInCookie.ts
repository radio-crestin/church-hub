/**
 * The cookie a sign-in link's server sets beside the session, for a minute:
 * proof, to the page the link lands on, that this very link's token was
 * accepted, so the chat keys in its fragment may be kept. Readable by the
 * page (not HttpOnly); it carries no secret.
 */
export const LINK_SIGN_IN_COOKIE = 'chat_keys_link'
