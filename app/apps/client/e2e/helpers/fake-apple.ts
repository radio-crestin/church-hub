import {
  createPublicKey,
  createSign,
  generateKeyPairSync,
  type KeyObject,
  randomBytes,
  verify,
} from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** An Apple account the stand-in signs in as. */
export interface FakeAppleAccount {
  sub: string
  /** Its real email, or a Hide My Email address. */
  email: string
}

/** A broken identity token, for a spec checking the backend refuses it. */
export type TokenFault =
  | 'wrongAudience'
  | 'wrongNonce'
  | 'wrongIssuer'
  | 'expired'
  | 'unverifiedEmail'
  | 'otherKey'

/** A token Apple revoked (POST /auth/revoke), as the backend sent it. */
export interface RevokedToken {
  token: string
  hint: string
  clientId: string
}

const TEAM_ID = 'E2ETEAM001'
const KEY_ID = 'E2EKEY0001'
export const APPLE_SERVICES_ID = 'ro.radiocrestin.churchhub.e2e'
export const APPLE_BUNDLE_ID = 'ro.radiocrestin.churchhub'
const ISSUER = 'https://appleid.apple.com'

const b64url = (value: Buffer | string) =>
  Buffer.from(value).toString('base64url')

function signJwt(
  payload: Record<string, unknown>,
  key: KeyObject,
  kid: string,
): string {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid }))
  const body = b64url(JSON.stringify(payload))
  const signer = createSign('RSA-SHA256')
  signer.update(`${head}.${body}`)
  return `${head}.${body}.${signer.sign(key).toString('base64url')}`
}

function readBody(req: IncomingMessage): Promise<URLSearchParams> {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => resolve(new URLSearchParams(body)))
  })
}

/**
 * Sign in with Apple's endpoints for specs. The authorization page answers
 * at once as `account`, with the form post Apple sends to the callback (the
 * `user` field only the first time an account authorizes, as Apple does).
 * The token endpoint checks the backend's client secret (ES256, the team,
 * the client id, signed with the key handed to the backend) and swaps the
 * code for an identity token signed by this stand-in's JWKS, carrying the
 * nonce of the authorization; `fault` breaks the next token. The revoke
 * endpoint records what it was given. The sync service is pointed here
 * (serviceEnv).
 */
export class FakeApple {
  account: FakeAppleAccount = {
    sub: '000123.e2eapple.0001',
    email: 'apple.member@example.com',
  }
  /** The next identity token is broken this way, then tokens are fine again. */
  fault: TokenFault | null = null
  readonly revoked: RevokedToken[] = []
  private readonly tokenKey = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  })
  private readonly otherKey = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  })
  private readonly clientKey = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  })
  private readonly codes = new Map<
    string,
    { account: FakeAppleAccount; nonce: string; clientId: string }
  >()
  private readonly authorized = new Set<string>()
  private server: Server | undefined

  async start(): Promise<void> {
    this.server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/auth/authorize') {
        const page = this.authorizePage(url.searchParams)
        res.writeHead(200, { 'Content-Type': 'text/html' }).end(page)
        return
      }
      if (url.pathname === '/auth/keys') {
        const jwk = this.tokenKey.publicKey.export({ format: 'jwk' })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            keys: [{ ...jwk, kid: 'e2e-apple', use: 'sig', alg: 'RS256' }],
          }),
        )
        return
      }
      if (url.pathname === '/auth/token' && req.method === 'POST') {
        const form = await readBody(req)
        const answer = this.token(form)
        res.writeHead(answer ? 200 : 400, {
          'Content-Type': 'application/json',
        })
        res.end(JSON.stringify(answer ?? { error: 'invalid_grant' }))
        return
      }
      if (url.pathname === '/auth/revoke' && req.method === 'POST') {
        const form = await readBody(req)
        const clientId = form.get('client_id') ?? ''
        if (!this.isClientSecret(form.get('client_secret'), clientId)) {
          res.writeHead(400).end(JSON.stringify({ error: 'invalid_client' }))
          return
        }
        this.revoked.push({
          token: form.get('token') ?? '',
          hint: form.get('token_type_hint') ?? '',
          clientId,
        })
        res.writeHead(200).end()
        return
      }
      res.writeHead(404).end()
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
  }

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  /** The sync service's settings that send its Apple sign-ins here. */
  get serviceEnv(): Record<string, string> {
    return {
      APPLE_TEAM_ID: TEAM_ID,
      APPLE_SERVICES_ID: APPLE_SERVICES_ID,
      APPLE_BUNDLE_ID: APPLE_BUNDLE_ID,
      APPLE_KEY_ID: KEY_ID,
      APPLE_PRIVATE_KEY: this.clientKey.privateKey
        .export({ format: 'pem', type: 'pkcs8' })
        .toString()
        .replace(/\n/g, '\\n'),
      APPLE_AUTH_URL: `${this.url}/auth/authorize`,
      APPLE_TOKEN_URL: `${this.url}/auth/token`,
      APPLE_KEYS_URL: `${this.url}/auth/keys`,
      APPLE_REVOKE_URL: `${this.url}/auth/revoke`,
    }
  }

  /**
   * What Apple would post to the callback for an authorization request:
   * the fields of the authorization page's form, and where it posts them.
   */
  answer(authorizeUrl: string): { action: string; fields: URLSearchParams } {
    const params = new URL(authorizeUrl).searchParams
    const code = randomBytes(12).toString('hex')
    const clientId = params.get('client_id') ?? ''
    this.codes.set(code, {
      account: { ...this.account },
      nonce: params.get('nonce') ?? '',
      clientId,
    })
    const fields = new URLSearchParams({
      code,
      state: params.get('state') ?? '',
    })
    if (!this.authorized.has(this.account.sub)) {
      this.authorized.add(this.account.sub)
      fields.set(
        'user',
        JSON.stringify({
          name: { firstName: 'E2E', lastName: 'Apple' },
          email: this.account.email,
        }),
      )
    }
    return { action: params.get('redirect_uri') ?? '', fields }
  }

  /** An authorization code for a native sign-in (the app's sheet), and its identity token. */
  nativeSignIn(nonce: string): {
    authorizationCode: string
    identityToken: string
  } {
    const code = randomBytes(12).toString('hex')
    this.codes.set(code, {
      account: { ...this.account },
      nonce,
      clientId: APPLE_BUNDLE_ID,
    })
    return {
      authorizationCode: code,
      identityToken: this.identityToken(this.account, nonce, APPLE_BUNDLE_ID),
    }
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server?.close(resolve))
  }

  private authorizePage(params: URLSearchParams): string {
    const { action, fields } = this.answer(`http://x/?${params}`)
    const inputs = [...fields]
      .map(
        ([name, value]) =>
          `<input type="hidden" name="${name}" value="${value.replace(/"/g, '&quot;')}">`,
      )
      .join('')
    return `<!doctype html><title>Sign in with Apple</title><form method="post" action="${action}">${inputs}</form><script>document.forms[0].submit()</script>`
  }

  private token(form: URLSearchParams) {
    const clientId = form.get('client_id') ?? ''
    if (!this.isClientSecret(form.get('client_secret'), clientId)) return null
    const code = form.get('code') ?? ''
    const grant = this.codes.get(code)
    this.codes.delete(code)
    if (!grant || grant.clientId !== clientId) return null
    return {
      access_token: `apple-access-${randomBytes(8).toString('hex')}`,
      refresh_token: `apple-refresh-${randomBytes(8).toString('hex')}`,
      token_type: 'bearer',
      expires_in: 3600,
      id_token: this.identityToken(grant.account, grant.nonce, clientId),
    }
  }

  private identityToken(
    account: FakeAppleAccount,
    nonce: string,
    audience: string,
  ): string {
    const fault = this.fault
    this.fault = null
    const now = Math.floor(Date.now() / 1000)
    const payload = {
      iss: fault === 'wrongIssuer' ? 'https://appleid.example.com' : ISSUER,
      aud: fault === 'wrongAudience' ? 'com.someone.else' : audience,
      exp: fault === 'expired' ? now - 60 : now + 600,
      iat: now,
      sub: account.sub,
      nonce: fault === 'wrongNonce' ? 'another-nonce' : nonce,
      email: account.email,
      email_verified: fault === 'unverifiedEmail' ? 'false' : 'true',
      is_private_email: String(
        account.email.endsWith('@privaterelay.appleid.com'),
      ),
    }
    const key = fault === 'otherKey' ? this.otherKey : this.tokenKey
    return signJwt(payload, key.privateKey, 'e2e-apple')
  }

  /**
   * A server-to-server notification about `account`, as Apple posts it to
   * the app's endpoint (`{"payload": "<JWT>"}`, its `events` claim a JSON
   * string); `forged` signs it with a key Apple doesn't publish.
   */
  notification(type: string, sub: string, forged = false): { payload: string } {
    const now = Math.floor(Date.now() / 1000)
    const events = JSON.stringify({ type, sub, event_time: now * 1000 })
    const payload = {
      iss: ISSUER,
      aud: APPLE_BUNDLE_ID,
      iat: now,
      jti: randomBytes(8).toString('hex'),
      events,
    }
    const key = forged ? this.otherKey : this.tokenKey
    return { payload: signJwt(payload, key.privateKey, 'e2e-apple') }
  }

  /** Whether `secret` is a client secret the backend signed for `clientId` with the team's key. */
  private isClientSecret(secret: string | null, clientId: string): boolean {
    const [head, body, signature] = (secret ?? '').split('.')
    if (!head || !body || !signature) return false
    const header = JSON.parse(Buffer.from(head, 'base64url').toString())
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
    const signed = verify(
      'sha256',
      Buffer.from(`${head}.${body}`),
      {
        key: createPublicKey(this.clientKey.privateKey),
        dsaEncoding: 'ieee-p1363',
      },
      Buffer.from(signature, 'base64url'),
    )
    return (
      signed &&
      header.alg === 'ES256' &&
      header.kid === KEY_ID &&
      claims.iss === TEAM_ID &&
      claims.sub === clientId &&
      claims.aud === ISSUER &&
      claims.exp > Math.floor(Date.now() / 1000)
    )
  }
}
