import type { CodexEar } from './readCodexEar'

const MISSING: Record<Exclude<CodexEar['state'], 'ready'>, string> = {
  notInstalled: "Codex isn't installed on this computer",
  signedOut: "Codex isn't signed in on this computer",
  apiKey:
    'Codex is signed in with an API key here, and listening uses only a ChatGPT sign-in',
  tooOld: 'The Codex on this computer is too old to take sound in',
}

/** What an agent is told when Codex can't listen: nothing was sent, who sets it up, and to measure meanwhile. */
export const codexEarProblem = (state: keyof typeof MISSING) =>
  `${MISSING[state]}, so nothing was sent. A person sets it up in Settings › Mixing › Listening and analysis. Measure instead: audio_analyze and audio_spectrogram run on this computer.`
