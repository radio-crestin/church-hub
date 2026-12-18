/** The base name of a path written on any system ("C:\\Audio\\x.wav" on a Mac too). */
export function baseName(ref: string): string {
  return ref.split(/[\\/]/).pop() ?? ref
}
