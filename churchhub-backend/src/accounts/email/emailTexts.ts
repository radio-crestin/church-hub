import accountsEN from '@church-hub/locales/en/accounts.json'
import accountsRO from '@church-hub/locales/ro/accounts.json'

const TEXTS = { en: accountsEN, ro: accountsRO }

/** The languages emails are written in. */
export type EmailLanguage = keyof typeof TEXTS

/** The emails' texts in `language` (the app's locale files, namespace "accounts"). */
export const emailTexts = (language: EmailLanguage) => TEXTS[language]

/** Romanian when the page asked in Romanian (its Accept-Language), else English. */
export const languageOf = (acceptLanguage: string | null | undefined): EmailLanguage =>
  acceptLanguage?.trim().toLowerCase().startsWith('ro') ? 'ro' : 'en'

/** `text` with its {{name}} placeholders filled in. */
export const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''))
