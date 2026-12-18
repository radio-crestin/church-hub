/** A program's file name on this OS: `uv.exe` on Windows, `uv` elsewhere. */
export const exeName = (name: string) =>
  process.platform === 'win32' ? `${name}.exe` : name
