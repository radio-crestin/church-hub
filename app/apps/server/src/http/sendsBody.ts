/** Whether a request brings a body, told from its headers: reading `req.body` would open it. */
export function sendsBody(req: Request): boolean {
  return (
    req.headers.has('transfer-encoding') ||
    Number(req.headers.get('content-length')) > 0
  )
}
