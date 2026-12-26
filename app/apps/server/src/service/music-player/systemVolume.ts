import { AUDIO_SERVER_URL } from './audioServerUrl'
import { latestOnly } from './latestOnly'
import { createLogger } from '../../utils/logger'

/**
 * The computer's own volume (Windows' slider), through the desktop shell's
 * audio server (tauri/crates/system-volume). Each set and each change from
 * outside raises its version, so an answer older than our last set is known
 * and dropped: the two never chase each other.
 */
interface SystemVolume {
  supported: boolean
  /** In percent; null while the computer has no sound output. */
  level: number | null
  version: number
}

const logger = createLogger('music-player')

const RETRY_MS = 2000

let version = 0
/** Counts the sets, so an answer that left before one is known as old. */
let sets = 0
let sending: Promise<void> | null = null
let following: AbortController | null = null

async function ask(
  method: 'GET' | 'POST',
  query = '',
  options: RequestInit = {},
): Promise<SystemVolume | null> {
  try {
    const response = await fetch(`${AUDIO_SERVER_URL}/system-volume${query}`, {
      method,
      ...options,
    })
    return response.ok ? ((await response.json()) as SystemVolume) : null
  } catch (error) {
    if (!options.signal?.aborted) {
      logger.warning(`The system's volume did not answer: ${error}`)
    }
    return null
  }
}

/** Whether it can be followed here, and what it is now. */
export async function readSystemVolume(): Promise<
  Pick<SystemVolume, 'supported' | 'level'>
> {
  const answer = await ask('GET')
  if (answer) version = answer.version
  return answer ?? { supported: false, level: null }
}

const sendLevel = latestOnly(async (level: number) => {
  sets += 1
  const answer = await ask('POST', '', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ level }),
  })
  if (answer) version = answer.version
})

export async function setSystemVolume(level: number): Promise<void> {
  sending = sendLevel(level)
  await sending
}

/** Tells `onChange` each volume somebody else sets, until it is unfollowed. */
export function followSystemVolume(onChange: (level: number) => void): void {
  if (following) return
  following = new AbortController()
  follow(following.signal, onChange).catch((error) => {
    logger.error(`The system's volume is no longer followed: ${error}`)
  })
}

export function unfollowSystemVolume(): void {
  following?.abort()
  following = null
}

async function follow(
  signal: AbortSignal,
  onChange: (level: number) => void,
): Promise<void> {
  while (!signal.aborted) {
    const setsBefore = sets
    // Answers once somebody else changed it, or after a while.
    const answer = await ask('GET', `?after=${version}`, { signal })
    if (signal.aborted) return
    if (!answer || answer.level === null) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
      continue
    }
    await sending
    // A set of ours went out meanwhile: the answer may be from before it.
    if (sets !== setsBefore && answer.version <= version) continue
    // Lower than what we knew: the audio server started again.
    if (answer.version === version) continue
    version = answer.version
    if (!signal.aborted) onChange(answer.level)
  }
}
