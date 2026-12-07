/**
 * The localStorage keys of this browser's churches (churchBinding.ts): the
 * list it keeps, and the one binding of before several churches, moved into
 * the list on the web app's next start. The landing page reads only whether
 * either is there, to offer the dashboard instead of sign-in
 * (app/apps/landing/src/pages/churchScript.ts).
 */
export const CHURCH_BINDINGS_KEY = 'church-hub-church-bindings'
export const SINGLE_CHURCH_BINDING_KEY = 'church-hub-church-binding'
