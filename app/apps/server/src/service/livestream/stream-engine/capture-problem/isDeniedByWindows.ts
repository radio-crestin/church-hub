const CONSENT =
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore'

/** Whether a consent key says Deny; a key that isn't there denies nothing. */
async function says(key: string): Promise<boolean> {
  const query = Bun.spawn(['reg', 'query', key, '/v', 'Value'], {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'ignore',
    timeout: 3_000,
    windowsHide: true,
  })
  return /\bDeny\b/.test(await new Response(query.stdout).text())
}

/**
 * Whether Windows' privacy settings keep desktop apps from the camera or the
 * microphone: for the computer, for this user, or for desktop apps alone.
 * They are only read.
 */
export async function isDeniedByWindows(
  kind: 'video' | 'audio',
): Promise<boolean> {
  if (process.platform !== 'win32') return false
  const store = `${CONSENT}\\${kind === 'video' ? 'webcam' : 'microphone'}`
  const denied = await Promise.all(
    [`HKLM\\${store}`, `HKCU\\${store}`, `HKCU\\${store}\\NonPackaged`].map(
      says,
    ),
  )
  return denied.includes(true)
}
