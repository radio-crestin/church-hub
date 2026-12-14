/**
 * Lets the user pick a file through the webview's own file picker, the same
 * in the browser and the apps, so no window needs file access. The input
 * stays in the page until it answers (a detached one can be collected first).
 * Resolves to null when the picker was dismissed. macOS offers every file
 * whatever `extensions` says: callers check what they read.
 */
export function pickFile(extensions: string[]): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.hidden = true
    input.accept = extensions.map((extension) => `.${extension}`).join(',')
    const answer = (file: File | null) => {
      input.remove()
      resolve(file)
    }
    input.onchange = () => answer(input.files?.[0] ?? null)
    input.oncancel = () => answer(null)
    document.body.appendChild(input)
    input.click()
  })
}
