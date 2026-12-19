import { basename, isAbsolute } from 'node:path'

import { resolveProgram } from './resolveProgram'

export interface ShellProgram {
  program: string
  args: string[]
  label: string
}

/**
 * This computer's shell (AI Mixing's default_shell): PowerShell 7, else
 * Windows PowerShell; on a Mac or Linux the user's login shell, else zsh on a
 * Mac and bash elsewhere.
 */
export function defaultShell(): ShellProgram {
  if (process.platform === 'win32') {
    const program = resolveProgram('pwsh') ?? 'powershell.exe'
    return { program, args: ['-NoLogo'], label: 'PowerShell' }
  }
  const own = process.env.SHELL
  const program =
    own && isAbsolute(own) && Bun.which(own)
      ? own
      : process.platform === 'darwin'
        ? '/bin/zsh'
        : '/bin/bash'
  return { program, args: ['-l'], label: basename(program) }
}
