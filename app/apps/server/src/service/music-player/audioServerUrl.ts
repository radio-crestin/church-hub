// Tauri's embedded rodio audio server, on the port the shell found free for
// this copy of the app; the e2e suite points it at a stand-in.
const AUDIO_SERVER_PORT = Number(
  process.env.CHURCH_HUB_AUDIO_SERVER_PORT ?? 3199,
)
export const AUDIO_SERVER_URL = `http://127.0.0.1:${AUDIO_SERVER_PORT}`
