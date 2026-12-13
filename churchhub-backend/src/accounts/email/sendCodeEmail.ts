import { codeEmail } from './codeEmail'
import type { EmailSettings } from './emailSettings'
import { languageOf } from './emailTexts'
import { sendEmail } from './sendEmail'

/**
 * better-auth's emailOTP sender: a sign-in code, in the language the page
 * asked in. Its slot was taken before the code was made (guardCodeRequest).
 */
export const sendCodeEmail =
  (settings: EmailSettings) =>
  async (
    { email, otp, type }: { email: string; otp: string; type: string },
    ctx?: { request?: Request }
  ): Promise<void> => {
    if (type !== 'sign-in') return
    const language = languageOf(ctx?.request?.headers.get('accept-language'))
    await sendEmail(settings, codeEmail(language, email, otp))
  }
