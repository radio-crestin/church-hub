export interface ProgressRequest {
  method: 'POST' | 'PUT'
  headers: Record<string, string>
  body: Blob
  /** Sends the app's cookie (the church PC); a bucket upload doesn't. */
  withCredentials?: boolean
}

/**
 * An upload that reports how much is sent (0–1), which fetch can't: an
 * XMLHttpRequest. Resolves with the status and body text, whatever the
 * status; rejects only when the request never completes.
 */
export function sendWithProgress(
  url: string,
  request: ProgressRequest,
  onProgress?: (fraction: number) => void,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(request.method, url)
    xhr.withCredentials = request.withCredentials ?? false
    for (const [name, value] of Object.entries(request.headers)) {
      xhr.setRequestHeader(name, value)
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText })
    xhr.onerror = () =>
      reject(new Error(`Upload to ${new URL(url).host} failed`))
    xhr.onabort = () => reject(new Error('Upload aborted'))
    xhr.send(request.body)
  })
}
