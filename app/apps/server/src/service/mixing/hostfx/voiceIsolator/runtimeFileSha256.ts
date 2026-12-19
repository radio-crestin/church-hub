import type { RuntimeFile } from './voiceIsolatorPackages'

const fakeAudio = () => process.env.CHURCH_HUB_TEST_FAKE_AUDIO === 'true'

/** What an e2e server (the fake engine) writes for a runtime file instead of downloading it. */
export function standInOf(file: RuntimeFile): string {
  return `stand-in ${file.name}`
}

/** The SHA-256 a runtime file must have: its pin, or on an e2e server its stand-in's. */
export function runtimeFileSha256(file: RuntimeFile): string {
  if (!fakeAudio()) return file.sha256
  return new Bun.CryptoHasher('sha256').update(standInOf(file)).digest('hex')
}
