/**
 * Where the web app opens once it has a church (or as a guest): the control
 * room. Never the site's root: on the hub, `/` is the landing page, served
 * by another container (docs/backend-endpoint.md, "One host").
 */
export const APP_HOME = `${import.meta.env.BASE_URL}present`
