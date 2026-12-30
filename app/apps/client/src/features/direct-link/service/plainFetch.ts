/**
 * fetch to the computer's open address, never through the direct link that
 * takes window.fetch over (installTunnel): only what its door answers.
 */
export const plainFetch: typeof fetch =
  typeof window === 'undefined' ? fetch : window.fetch.bind(window)
