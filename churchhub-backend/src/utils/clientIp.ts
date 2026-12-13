import type { Context } from 'hono'
import { requestIp } from './requestIp'

/** The visitor's address, as the routes read it (requestIp). */
export const clientIp = (c: Context): string => requestIp(c.req.raw)
