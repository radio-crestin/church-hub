import { AudioProcessError } from '../../audio/audioProcessError'
import { MixingInputError } from '../../console/mixingErrors'

/** A setup sent to the mix (validate, apply): one it refuses (`bad_request`, its reason) is the caller's mistake. */
export async function checkedSetup<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send()
  } catch (error) {
    if (error instanceof AudioProcessError && error.code === 'bad_request') {
      throw new MixingInputError(error.message)
    }
    throw error
  }
}
