import { connect } from 'node:net'

/** What a caller got: the answer's status, or that the connection was closed with no answer, before or after it asked. */
export type FeedAnswer = number | 'closed before it asked' | 'no answer'

const statusOf = (answer: string) => Number(answer.split(' ')[1])

/**
 * One connection to the feed a mix goes out on, opened now and asked on later,
 * as HTTP libraries keep a spare one open (Node 22's fetch does, Node 24's
 * doesn't). `halfway`: it has begun to ask and goes on slowly, a header line
 * at a time, so the feed never loses patience with it, however long it takes.
 */
export async function connectToFeed(port: number, { halfway = false } = {}) {
  const socket = connect(port, '127.0.0.1')
  let got = ''
  let closed = false
  socket.on('data', (data) => {
    got += data.toString('latin1')
  })
  // A connection the feed closes while a line is on its way ends in an error: closed all the same.
  socket.on('error', () => {})
  socket.on('close', () => {
    closed = true
  })
  const head = `GET /mix.wav HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n`
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('error', reject)
  })
  if (halfway) socket.write(head)
  const slowly = halfway
    ? setInterval(() => socket.writable && socket.write('X-Slow: 1\r\n'), 500)
    : undefined

  return {
    /** Asks for the sound, or finishes asking, and waits for the answer. */
    async ask(): Promise<FeedAnswer> {
      clearInterval(slowly)
      if (closed && !halfway) return 'closed before it asked'
      if (closed) return got ? statusOf(got) : 'no answer'
      socket.write(halfway ? '\r\n' : `${head}\r\n`)
      await new Promise<void>((resolve) => {
        socket.once('close', resolve)
        socket.on('data', () => got.includes('\r\n\r\n') && resolve())
        if (closed) resolve()
      })
      return got ? statusOf(got) : 'no answer'
    },
    close(): void {
      clearInterval(slowly)
      socket.destroy()
    },
  }
}
