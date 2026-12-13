import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import { isPublicPanel } from './panelPath'

/**
 * The base the panel's sign-in runs on, the panel at `<base>/admin`: the
 * public base it is served on, or the admin listener's own address (e.g.
 * http://localhost:8788 through a port-forward), whose /accounts routes
 * then take Google's answer.
 */
export const panelBase = (env: Bindings, requestUrl: string): string =>
  isPublicPanel(env) ? publicBaseUrl(env, requestUrl) : new URL(requestUrl).origin
