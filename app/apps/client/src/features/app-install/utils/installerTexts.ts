import {
  cta as enCta,
  systems as enSystems,
} from '~/i18n/locales/en/landing.json'
import {
  cta as roCta,
  systems as roSystems,
} from '~/i18n/locales/ro/landing.json'
import { landingLocale } from './landingLocale'
import type { InstallerText } from '../../../../../landing/src/release/describeInstaller'

const TEXTS = {
  en: { cta: enCta, systems: enSystems },
  ro: { cta: roCta, systems: roSystems },
}

/**
 * The landing page's words for its download button ("Download for macOS
 * (Apple Silicon)", version, size, "Other systems"), in the app's language:
 * only those two parts of its namespace, not the whole page's.
 */
export function installerTexts(language: string): InstallerText {
  return TEXTS[landingLocale(language)]
}
