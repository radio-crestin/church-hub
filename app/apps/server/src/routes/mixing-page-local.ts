import { proxyLocalPage } from '../service/mixing/pages/local'

/** `/api/mixing/pages/<id>/local/<secret>` and the path under it. */
const ROUTE =
  /^\/api\/mixing\/pages\/([a-z0-9][a-z0-9-]{0,63})\/local\/([0-9a-f]{48})(\/.*)?$/

/**
 * A page a program on this computer serves (page_live_start with port and
 * pid), for every device (public: the link's 192-bit secret is its only key,
 * as a frame can't send the person's token; only page viewers read it, from
 * page_list). Any method under the page goes to that program alone.
 */
export async function handleLocalPageRoutes(
  req: Request,
  url: URL,
): Promise<Response | null> {
  const match = ROUTE.exec(url.pathname)
  if (!match) return null
  const [, id = '', secret = '', rest] = match
  // Its relative links resolve under the page only with the slash.
  if (rest === undefined) {
    return new Response(null, {
      status: 308,
      headers: { Location: `${url.pathname}/${url.search}` },
    })
  }
  return proxyLocalPage(req, { id, secret, path: `${rest}${url.search}` })
}
