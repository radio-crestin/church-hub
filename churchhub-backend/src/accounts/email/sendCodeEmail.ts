import type { SyncStore } from '../../sync/state/ChurchState'
import { codeEmail } from './codeEmail'
import type { EmailSettings } from './emailSettings'
import { languageOf } from './emailTexts'
import { forgetCodeTries } from './forgetCodeTries'
import { sendEmail } from './sendEmail'

/**
 * better-auth's emailOTP sender, called once it has made and kept a code
 * (its slot taken first: guardCodeRequest): the new code starts with all
 * its tries, and goes out in the language the page asked in.
 */
export const sendCodeEmail =
  (settings: EmailSettings, store: SyncStore) =>
  async (
    { email, otp, type }: { email: string; otp: string; type: string },
    ctx?: { request?: Request }
  ): Promise<void> => {
    if (type !== 'sign-in') return
    await forgetCodeTries(store, email)
    const language = languageOf(ctx?.request?.headers.get('accept-language'))
    await sendEmail(settings, codeEmail(language, email, otp))
  }
