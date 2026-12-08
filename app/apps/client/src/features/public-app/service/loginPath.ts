const BASE = import.meta.env.BASE_URL

/** The web sign-in's own page: where Google sends the browser back. */
export const LOGIN_PATH = `${BASE}login`

/** The sign-in, asked for from a church's page: that church opens when the account is its user. */
export const loginPathFor = (slug: string) =>
  `${LOGIN_PATH}?${new URLSearchParams({ church: slug })}`

/** The sign-in, asked for to start or join one more church (the app's church switcher). */
export const ADD_CHURCH_PATH = `${LOGIN_PATH}?add=1`
