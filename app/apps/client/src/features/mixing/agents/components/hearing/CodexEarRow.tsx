import { useTranslation } from 'react-i18next'

import { isLocalhost } from '~/config'
import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'
import { SettingsStatusDot } from '~/features/settings/components/SettingsStatusDot'
import { Button } from '~/ui/button'
import { CODEX_INSTALL_URL } from '../../constants'
import type { CodexEar, CodexSignIn } from '../../hearingTypes'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'

interface CodexEarRowProps {
  canSignIn: boolean
}

/** Whether this computer's Codex can listen, and the one button for what is missing: get it, or sign in with ChatGPT. */
export function CodexEarRow({ canSignIn }: CodexEarRowProps) {
  const { t } = useTranslation('mixing')
  const ear = useMixingTool<CodexEar>('analysis', 'app_hearing_codex')
  const signIn = useMixingToolAction<object, CodexSignIn>(
    'analysis',
    'app_hearing_codex_sign_in',
  )
  const state = ear.isError ? 'failed' : (ear.data?.state ?? 'checking')
  const signsIn = state === 'signedOut' || state === 'apiKey'
  // The sign-in page comes back to this computer, so only a browser here finishes it.
  const here = isLocalhost()
  const failure = signIn.error ?? ear.error

  return (
    <div
      data-testid="mixing-hearing-codex"
      data-state={state}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3"
    >
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex items-center gap-2 text-sm font-medium text-fg">
          <SettingsStatusDot tone={state === 'ready' ? 'ok' : 'off'} />
          {t(`agents.hearing.codex.${state}.title`)}
        </p>
        <p className="mt-0.5 text-sm text-fg-hint">
          {t(`agents.hearing.codex.${state}.hint`)}
          {signsIn && !here && ` ${t('agents.hearing.codex.signInThere')}`}
        </p>
        {failure && (
          <p className="mt-1 break-words text-sm text-danger" role="alert">
            {failure.message}
          </p>
        )}
      </div>
      {signsIn && here && (
        <Button
          variant="primary"
          size="sm"
          disabled={!canSignIn || signIn.isPending}
          onClick={() =>
            signIn.mutate(
              {},
              { onSuccess: ({ url }) => void openExternalUrl(url) },
            )
          }
          data-testid="mixing-hearing-codex-sign-in"
          className="max-md:h-11"
        >
          {t('agents.hearing.codex.signIn')}
        </Button>
      )}
      {(state === 'notInstalled' || state === 'tooOld') && (
        <Button
          variant="primary"
          size="sm"
          onClick={() => void openExternalUrl(CODEX_INSTALL_URL)}
          data-testid="mixing-hearing-codex-get"
          className="max-md:h-11"
        >
          {t(`agents.hearing.codex.${state}.button`)}
        </Button>
      )}
    </div>
  )
}
