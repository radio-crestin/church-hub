/**
 * Starts the default shell in a terminal (Bun.Terminal: openpty on macOS
 * and Linux, ConPTY on Windows), watches it over /ws/terminal with a
 * ticket, runs one command and closes it: the PTY works in the compiled
 * sidecar with no native module. Resolves to what the shell printed.
 */
export async function smokeTerminal(
  baseUrl: string,
  cookie: string,
): Promise<string> {
  const headers = { cookie, 'Content-Type': 'application/json' }
  const started = await fetch(`${baseUrl}/api/mixing/terminals`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ agent: 'shell', cols: 100, rows: 30 }),
  })
  if (started.status !== 201) {
    throw new Error(`starting a shell answered ${started.status}`)
  }
  const { id } = ((await started.json()) as { data: { id: string } }).data
  try {
    const ticket = await fetch(`${baseUrl}/api/mixing/terminals/${id}/ticket`, {
      method: 'POST',
      headers,
    })
    const { data } = (await ticket.json()) as { data: { ticket: string } }
    return await printed(
      `${baseUrl.replace(/^http/, 'ws')}/ws/terminal?ticket=${data.ticket}`,
    )
  } finally {
    await fetch(`${baseUrl}/api/mixing/terminals/${id}`, {
      method: 'DELETE',
      headers,
    })
  }
}

/** Types one command that prints `smoke-42` (bash, zsh or PowerShell) and collects the output. */
function printed(url: string): Promise<string> {
  const command =
    process.platform === 'win32'
      ? 'Write-Output ("smoke-" + 6*7)\r'
      : 'echo smoke-$((6*7))\r'
  const socket = new WebSocket(url)
  socket.binaryType = 'arraybuffer'
  const decoder = new TextDecoder()
  let output = ''
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.close()
      resolve(output)
    }, 15_000)
    socket.onmessage = (event) => {
      if (typeof event.data === 'string') return
      output += decoder.decode(new Uint8Array(event.data), { stream: true })
      if (output.includes('smoke-42')) {
        clearTimeout(timer)
        socket.close()
        resolve(output)
      }
    }
    socket.onopen = () => {
      // The shell reads its profile first; type once it has had a moment.
      setTimeout(
        () => socket.send(JSON.stringify({ t: 'input', data: command })),
        1500,
      )
    }
    socket.onerror = () => {
      clearTimeout(timer)
      reject(new Error('the terminal socket failed'))
    }
  })
}
