import { createServer } from 'node:net'

/** Throws, saying so plainly, when another program holds the ingest port. */
export function assertPortFree(port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', (error: NodeJS.ErrnoException) => {
      reject(
        new Error(
          error.code === 'EADDRINUSE'
            ? `Port ${port} is used by another program: pick another port in Livestream › Stream source`
            : `Port ${port} cannot be opened: ${error.message}`,
        ),
      )
    })
    probe.listen(port, host, () => probe.close(() => resolve()))
  })
}
