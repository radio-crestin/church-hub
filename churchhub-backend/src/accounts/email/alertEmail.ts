import type { Email } from './sendEmail'
import { emailTexts, fill } from './emailTexts'

/**
 * The one alert a day, sent when the codes anyone may take are used up:
 * to the admin's address (ADMIN_ALERT_EMAIL), in English then Romanian.
 */
export function alertEmail(
  to: string,
  limit: number,
  allowance: { anyone: number; known: number },
  day: string
): Email {
  const values = { limit, codes: allowance.anyone, reserve: allowance.known - allowance.anyone, day }
  const [en, ro] = (['en', 'ro'] as const).map((language) => emailTexts(language).alertEmail)
  const body = [fill(en.body, values), fill(ro.body, values)]
  return {
    to,
    subject: fill(en.subject, values),
    text: body.join('\n\n'),
    html: `<!doctype html><html><body style="font:14px/20px system-ui,sans-serif;color:#222">${body.map((paragraph) => `<p>${paragraph}</p>`).join('')}</body></html>`,
  }
}
