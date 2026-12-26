/** A signed-in super admin's requests to the measured app. */
export class Api {
  private cookie = ''
  constructor(readonly url: string) {}

  async signIn() {
    const users = await this.get<{ id: number; isSuperAdmin: boolean }[]>(
      '/api/auth/local-users',
    )
    const admin = users.find((user) => user.isSuperAdmin)
    if (!admin) throw new Error('no super admin on this database')
    await this.post('/api/auth/login', { userId: admin.id })
    await this.post('/api/settings/app_settings', {
      key: 'onboarding_pending',
      value: 'false',
    })
  }

  /** The session cookie, for the browser's context. */
  get cookies() {
    return this.cookie.split('; ').map((pair) => {
      const at = pair.indexOf('=')
      return {
        name: pair.slice(0, at),
        value: pair.slice(at + 1),
        url: this.url,
      }
    })
  }

  get = <T>(path: string) => this.send<T>('GET', path)
  post = <T>(path: string, data?: unknown) => this.send<T>('POST', path, data)
  put = <T>(path: string, data?: unknown) => this.send<T>('PUT', path, data)

  private async send<T>(
    method: string,
    path: string,
    data?: unknown,
  ): Promise<T> {
    const res = await fetch(
      `${this.url.replace('localhost', '127.0.0.1')}${path}`,
      {
        method,
        headers: {
          'content-type': 'application/json',
          ...(this.cookie ? { cookie: this.cookie } : {}),
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      },
    )
    const set = res.headers.getSetCookie().map((line) => line.split(';')[0])
    if (set.length) this.cookie = set.join('; ')
    const text = await res.text()
    if (!res.ok)
      throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`)
    return (text ? JSON.parse(text).data : undefined) as T
  }
}
