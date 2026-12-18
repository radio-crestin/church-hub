import { useTranslation } from 'react-i18next'

import { CopyButton } from '../connect/CopyButton'

/** The prompt a person pastes into their agent's chat to run the playbook, with Copy. */
export function PlaybookPrompt({ prompt }: { prompt: string }) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-fg-label">{t('agents.playbooks.prompt')}</p>
      <pre
        data-testid="mixing-playbook-prompt"
        className="whitespace-pre-wrap break-words rounded-lg border border-line bg-field p-3 font-mono text-xs leading-relaxed text-fg"
      >
        {prompt}
      </pre>
      <div>
        <CopyButton text={prompt} testId="mixing-playbook-copy-prompt" />
      </div>
    </div>
  )
}
