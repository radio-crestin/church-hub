/**
 * Whether this server keeps the church's chat key. The church PC does; the
 * web app's own server in a browser (its shim) never does, so a browser
 * never makes a key of its own.
 */
export function keepsChatKeys(): boolean {
  return true
}
