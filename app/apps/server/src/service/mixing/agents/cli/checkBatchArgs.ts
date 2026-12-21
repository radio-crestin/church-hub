/**
 * A `.cmd` or `.bat` program runs through cmd.exe, which reads `" % & | < >
 * ^` and line breaks as its own syntax (AI Mixing's check_batch_file_args):
 * Bun.spawn refuses those in the program's path or arguments, and its error
 * quotes the argument, which may hold a token. Refused here first, with
 * nothing of the argument said, and a command line over cmd's limit too.
 */
export function checkBatchArgs(program: string, args: string[]): void {
  if (!/\.(cmd|bat)[ .]*$/i.test(program)) return
  if ([program, ...args].some((arg) => /["%&|<>^\r\n]/.test(arg))) {
    throw new Error(
      `${program} runs through cmd.exe, which can't take a character in its arguments safely`,
    )
  }
  const length = args.reduce((sum, arg) => sum + arg.length + 3, 0)
  if (length > 8000) throw new Error(`${program}'s command line is too long`)
}
