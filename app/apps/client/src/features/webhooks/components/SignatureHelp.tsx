import { ChevronRight, ExternalLink, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { webhookDocsUrl } from '../utils/webhookDocsUrl'

const VERIFY_EXAMPLE = `const expected = Buffer.from(
  'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex'),
)
const received = Buffer.from(req.headers['x-churchhub-signature'] ?? '')
const valid =
  received.length === expected.length && timingSafeEqual(received, expected)`

/** How a receiver checks that a request came from this Church Hub. */
export function SignatureHelp() {
  const { t } = useTranslation(['webhooks', 'settings'])
  const docsUrl = webhookDocsUrl()

  return (
    <SettingsSection
      title={t('settings:sections.webhooks.signature')}
      description={t('signature.description')}
      icon={ShieldCheck}
      testId="webhooks-signature-help"
    >
      <div className="space-y-3 text-sm text-fg-body">
        <details className="group">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
            <ChevronRight
              size={14}
              strokeWidth={1.75}
              className="text-fg-label group-open:rotate-90"
              aria-hidden
            />
            {t('signature.howTo')}
          </summary>
          <div className="mt-2 max-w-prose space-y-3">
            <p>{t('signature.body')}</p>
            <pre className="overflow-x-auto rounded-lg bg-field px-3 py-2 font-mono text-xs text-fg">
              {VERIFY_EXAMPLE}
            </pre>
            <p className="text-fg-label">{t('signature.retries')}</p>
          </div>
        </details>
        {docsUrl && (
          <a
            href={docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded text-focus hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
            {t('signature.docs')}
          </a>
        )}
      </div>
    </SettingsSection>
  )
}
