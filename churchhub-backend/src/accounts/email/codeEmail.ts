import type { Email } from './sendEmail'
import { type EmailLanguage, emailTexts, fill } from './emailTexts'

/**
 * The email carrying a sign-in code, in `language`: the code in its
 * subject (so a phone shows it at once) and set large in its body, how
 * long it works, and that it can be ignored.
 */
export function codeEmail(language: EmailLanguage, to: string, code: string): Email {
  const texts = emailTexts(language).codeEmail
  return {
    to,
    subject: fill(texts.subject, { code }),
    text: `${texts.heading}\n\n${code}\n\n${texts.body}\n\n${texts.ignore}\n`,
    html: `<!doctype html><html lang="${language}"><body style="margin:0;padding:24px;background:#f1f1f1;font:14px/20px Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#222">
<div style="max-width:420px;margin:0 auto;padding:24px;border-radius:12px;background:#fff">
<h1 style="margin:0 0 16px;font-size:18px;line-height:28px;color:#111">${texts.heading}</h1>
<p style="margin:0 0 16px;font-size:32px;line-height:40px;letter-spacing:6px;font-weight:600;color:#111">${code}</p>
<p style="margin:0 0 8px">${texts.body}</p>
<p style="margin:0;color:#5e5e5e;font-size:12px;line-height:16px">${texts.ignore}</p>
</div></body></html>`,
  }
}
