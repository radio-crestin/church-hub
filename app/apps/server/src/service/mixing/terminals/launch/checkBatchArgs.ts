/**
 * A `.cmd` or `.bat` program runs through cmd.exe, which reads `& | < > ^ %`
 * and line breaks in its arguments as commands: refuse those, and a command
 * line over cmd's limit (AI Mixing's check_batch_file_args).
 */
export function checkBatchArgs(program: string, args: string[]): void {
  if (!/\.(cmd|bat)$/i.test(program)) return
  const unsafe = args.find((arg) => /[&|<>^%\r\n]/.test(arg))
  if (unsafe !== undefined) {
    throw new Error(`${program} can't take this argument safely: ${unsafe}`)
  }
  const length = args.reduce((sum, arg) => sum + arg.length + 3, 0)
  if (length > 8000) throw new Error(`${program}'s command line is too long`)
}
