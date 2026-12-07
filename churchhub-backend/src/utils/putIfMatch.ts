/**
 * Stores (endpoint + bucket) seen matching If-Match only against the bare
 * ETag, remembered for the life of the process.
 */
const bareEtagStores = new Set<string>()

const bare = (etag: string) => etag.replace(/^"|"$/g, '')
const quoted = (etag: string) => `"${bare(etag)}"`

/**
 * A PUT with `If-Match: <etag>` on a store whose ETag form is not known
 * yet. R2 and AWS S3 match the quoted ETag (RFC 9110), while some
 * S3-compatible stores (Hetzner Object Storage) match only the bare one and
 * refuse the quoted form with 412 even when it is current. So a 412 is
 * checked against the object's current ETag: when they are the same, the PUT
 * goes again with the bare form, and the store is remembered as one that
 * wants it. A real conflict (another ETag, or no object) stays refused.
 */
export async function putIfMatch(
  store: string,
  etag: string,
  put: (ifMatch: string) => Promise<Response>,
  currentEtag: () => Promise<string | null>
): Promise<Response> {
  if (bareEtagStores.has(store)) return put(bare(etag))
  const refused = await put(quoted(etag))
  if (refused.status !== 412) return refused
  const current = await currentEtag()
  if (current === null || bare(current) !== bare(etag)) return refused
  await refused.body?.cancel()
  const retried = await put(bare(etag))
  if (retried.ok) bareEtagStores.add(store)
  return retried
}
