import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'

import type { S3Storage } from './types'

const TIMEOUT_MS = 15_000

const ruleFor = (origin: string) =>
  '<CORSRule>' +
  `<AllowedOrigin>${origin}</AllowedOrigin>` +
  '<AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod>' +
  '<AllowedHeader>*</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds>' +
  '</CORSRule>'

/** Read by its parts: a store gives a rule back in its own order, with an id. */
const letsIn = (rule: string, origin: string) =>
  [origin, '*'].some((allowed) =>
    rule.includes(`<AllowedOrigin>${allowed}</AllowedOrigin>`),
  ) && rule.includes('<AllowedMethod>GET</AllowedMethod>')

/**
 * Lets pages of `origin` read the bucket (its CORS rules), as a video
 * player in a browser needs. The rules the bucket has stay as they are;
 * ours is added after them. Throws when the store refuses it (keys that
 * only write objects may not change the bucket's rules).
 */
export async function allowReadsFrom(
  storage: S3Storage,
  origin: string,
): Promise<void> {
  const client = new AwsClient({
    accessKeyId: storage.accessKeyId,
    secretAccessKey: storage.secretAccessKey,
    region: storage.region ?? 'auto',
    service: 's3',
    retries: 0,
  })
  const url = `${storage.endpoint.replace(/\/+$/, '')}/${storage.bucket}?cors`
  const signal = () => AbortSignal.timeout(TIMEOUT_MS)

  const current = await client.fetch(url, { signal: signal() })
  if (!current.ok && current.status !== 404) {
    throw new Error(
      `The bucket's CORS rules can't be read: HTTP ${current.status}`,
    )
  }
  const rules: string[] = current.ok
    ? ((await current.text()).match(/<CORSRule>[\s\S]*?<\/CORSRule>/g) ?? [])
    : []
  if (rules.some((rule) => letsIn(rule, origin))) return
  const body = `<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${[...rules, ruleFor(origin)].join('')}</CORSConfiguration>`
  const saved = await client.fetch(url, {
    method: 'PUT',
    body,
    headers: {
      'Content-Type': 'application/xml',
      'Content-MD5': createHash('md5').update(body).digest('base64'),
    },
    signal: signal(),
  })
  if (!saved.ok) {
    throw new Error(`The bucket refused the CORS rule: HTTP ${saved.status}`)
  }
}
