import { framesLeftLoading } from './framesLeftLoading'

/** The most hashes kept: a frozen app is rare, a long list is no use. */
const MAX_HASHES = 20

/** Notes that an agent-made component started loading (true), or finished either way (false). */
export function rememberFrameLoading(hash: string, loading: boolean): void {
  const others = framesLeftLoading().filter((h) => h !== hash)
  const hashes = loading ? [...others, hash].slice(-MAX_HASHES) : others
  localStorage.setItem('church-hub-ui-loading', JSON.stringify(hashes))
}
