import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'

const FILES = join(import.meta.dirname, '../../../../assets/moving-backgrounds')

/** Gives a demo server the moving backgrounds the hub would: from the checkout. */
export async function serveMovingBackgrounds(port: number) {
  const server = createServer((request, response) => {
    // `<name>-<hash>.mp4`, as the public web app publishes them.
    const name = request.url?.match(/^\/([a-z-]+)-[0-9a-f]{8}\.mp4$/)?.[1]
    const file = join(FILES, `${name}.mp4`)
    if (!name || !existsSync(file)) {
      response.writeHead(404).end()
      return
    }
    createReadStream(file).pipe(response)
  })
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  )
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
