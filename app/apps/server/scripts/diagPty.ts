// TEMPORARY (CH-346): diagnoses Bun.Terminal on the Windows CI runner. Remove before hand-in.
import { release } from 'node:os'

import { terminalEnv } from '../src/service/mixing/terminals/launch/terminalEnv'

if (process.platform !== 'win32') process.exit(0)

const show = (bytes: string) => JSON.stringify(bytes).slice(0, 3000)

async function run(
  name: string,
  argv: string[],
  options: {
    env?: Record<string, string>
    input?: string
    delay?: number
    wait?: number
  },
) {
  let out = ''
  let ptyExit: string | null = null
  const started = Date.now()
  try {
    const proc = Bun.spawn(argv, {
      env: options.env,
      terminal: {
        cols: 100,
        rows: 30,
        data: (_t, bytes) => {
          out += new TextDecoder().decode(bytes)
        },
        exit: (_t, code) => {
          ptyExit = `${code} after ${Date.now() - started}ms`
        },
      },
    })
    if (options.input) {
      await Bun.sleep(options.delay ?? 1500)
      const n = proc.terminal?.write(options.input)
      console.log(
        `[diag] ${name}: wrote ${n} bytes at ${Date.now() - started}ms`,
      )
    }
    const code = await Promise.race([
      proc.exited,
      Bun.sleep(options.wait ?? 8000).then(() => 'still running'),
    ])
    console.log(
      `[diag] ${name}: exited=${code} ptyExit=${ptyExit} output=${show(out)}`,
    )
    proc.kill()
    proc.terminal?.close()
  } catch (error) {
    console.log(
      `[diag] ${name}: threw ${error instanceof Error ? error.stack : String(error)}`,
    )
  }
}

console.log(
  `[diag] bun ${Bun.version} os ${release()} pwsh=${Bun.which('pwsh')} powershell=${Bun.which('powershell.exe')}`,
)
const cmd = 'Write-Output ("smoke-" + 6*7)'
await run('cmd /c echo', ['cmd.exe', '/c', 'echo diag-cmd'], { wait: 5000 })
await run('cmd interactive', ['cmd.exe'], {
  input: 'echo diag-%OS%\r',
  wait: 5000,
})
await run(
  'powershell -Command',
  ['powershell.exe', '-NoLogo', '-Command', cmd],
  { wait: 10000 },
)
await run('powershell \\r', ['powershell.exe', '-NoLogo'], {
  input: `${cmd}\r`,
  delay: 1500,
  wait: 10000,
})
await run('powershell \\r late', ['powershell.exe', '-NoLogo'], {
  input: `${cmd}\r`,
  delay: 6000,
  wait: 10000,
})
await run('powershell \\r\\n', ['powershell.exe', '-NoLogo'], {
  input: `${cmd}\r\n`,
  delay: 3000,
  wait: 10000,
})
const pwsh = Bun.which('pwsh')
if (pwsh) {
  await run('pwsh \\r', [pwsh, '-NoLogo'], {
    input: `${cmd}\r`,
    delay: 3000,
    wait: 10000,
  })
  await run('pwsh \\r terminalEnv', [pwsh, '-NoLogo'], {
    env: terminalEnv({}),
    input: `${cmd}\r`,
    delay: 3000,
    wait: 10000,
  })
}
