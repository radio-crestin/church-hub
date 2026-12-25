import { iconTemplates } from './page/icons'
import { coreScript } from './page/script/core'
import { i18nScript } from './page/script/i18n'
import { auditSection } from './page/sections/audit'
import { backupsSection } from './page/sections/backups'
import { churchesSection } from './page/sections/churches'
import { curationSection } from './page/sections/curation'
import { feedbackSection } from './page/sections/feedback'
import { librariesSection } from './page/sections/libraries'
import { overviewSection } from './page/sections/overview'
import { storageSection } from './page/sections/storage'
import { shellMarkup, shellScript } from './page/shell'
import { adminStyles } from './page/styles'

const SECTIONS = [overviewSection, churchesSection, librariesSection, curationSection, storageSection, feedbackSection, backupsSection, auditSection]

/**
 * The admin panel's page: one static document (styles and script under a
 * per-response CSP nonce) with a sidebar of sections, each at its own hash
 * (#overview, #churches, …), that reads and changes everything through
 * admin/api, relative to the page: the same page works at /admin on the
 * admin listener and at <public base>/admin (e.g. /api/admin). Colours are
 * DESIGN.md's tokens in both themes. Its texts are in English and
 * Romanian, filled in by the script in the panel's language (i18nScript);
 * every value from the API is written with textContent, never as HTML.
 */
export function adminPage(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Church Hub</title>
<style nonce="${nonce}">${adminStyles}</style>
</head>
<body>
${shellMarkup(SECTIONS.map((section) => section.markup).join(''))}
${iconTemplates}
<script nonce="${nonce}">
${i18nScript}
${coreScript}
${shellScript}
${SECTIONS.map((section) => section.script).join('\n')}
boot()
</script>
</body>
</html>`
}
