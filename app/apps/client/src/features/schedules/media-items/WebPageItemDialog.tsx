import { Globe, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useTriedWebPage,
  useWebPages,
  type WebPageConfig,
  WebPagePicture,
  type WebPageTrial,
} from '~/features/presentation/web-page'
import { ItemDialog } from './ItemDialog'

interface WebPageItemDialogProps {
  initial: WebPageConfig | null
  isSaving: boolean
  onSave: (config: WebPageConfig) => void
  onClose: () => void
}

/**
 * A web page item: its address, the page as it will look, and its name, taken
 * from the page. The pages used before are one click away. An address that is
 * refused can't be saved; one that doesn't answer now can, with a warning.
 */
export function WebPageItemDialog({
  initial,
  isSaving,
  onSave,
  onClose,
}: WebPageItemDialogProps) {
  const { t } = useTranslation(['common', 'presentation'])
  const [address, setAddress] = useState(initial?.url ?? '')
  const [typedTitle, setTypedTitle] = useState(initial?.title ?? null)
  const { data } = useWebPages()
  const trial = useTriedWebPage(address)
  const title = typedTitle || trial.title
  const canSave = trial.url !== null

  return (
    <ItemDialog
      title={t('addMenu.webPage')}
      icon={<Globe size={20} className="text-fg-label" strokeWidth={1.5} />}
      testId="web-page-item-dialog"
      canSave={canSave}
      isSaving={isSaving}
      onSave={() => trial.url && onSave({ url: trial.url, title })}
      onClose={onClose}
    >
      <Field label={t('presentation:webPage.address')}>
        <span
          className={`flex h-10 items-center gap-2.5 rounded-[10px] bg-field px-3 focus-within:ring-1 focus-within:ring-inset ${ringOf(trial)}`}
        >
          <Globe
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-fg-label"
          />
          <input
            data-first-field
            type="text"
            inputMode="url"
            value={address}
            placeholder={t('presentation:webPage.addressPlaceholder')}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !trial.url) return
              event.preventDefault()
              onSave({ url: trial.url, title })
            }}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            data-testid="web-page-item-address"
            className="w-full min-w-0 bg-transparent text-base text-fg outline-none lg:text-sm"
          />
          {trial.isTrying && (
            <Loader2
              size={16}
              strokeWidth={1.5}
              className="shrink-0 animate-spin text-fg-label"
            />
          )}
        </span>
      </Field>
      {trial.error && (
        <p
          role="status"
          data-testid="web-page-item-error"
          className={`text-sm ${canSave ? 'text-warning' : 'text-danger'}`}
        >
          {t(`presentation:webPage.errors.${trial.error}`)}
        </p>
      )}
      {trial.pageId && <WebPagePicture pageId={trial.pageId} />}
      {canSave && (
        <Field label={t('presentation:webPage.name')}>
          <input
            type="text"
            value={typedTitle ?? trial.title}
            placeholder={trial.title}
            maxLength={200}
            onChange={(event) => setTypedTitle(event.target.value)}
            data-testid="web-page-item-title"
            className="h-10 w-full rounded-[10px] bg-field px-3 text-base text-fg outline-none placeholder:text-fg-hint focus:ring-1 focus:ring-inset focus:ring-focus lg:text-sm"
          />
        </Field>
      )}
      {!address && !!data?.used.length && (
        <div>
          <p className="pb-1 text-xs text-fg-hint">
            {t('presentation:webPage.usedBefore')}
          </p>
          {data.used.map((page) => (
            <button
              key={page.url}
              type="button"
              onClick={() => {
                setAddress(page.url)
                setTypedTitle(page.title)
              }}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-hover touch:min-h-11"
            >
              <Globe
                size={18}
                strokeWidth={1.5}
                className="shrink-0 text-fg-label"
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">
                  {page.title}
                </span>
                <span className="block truncate text-xs text-fg-hint">
                  {page.url.replace(/^https?:\/\//, '')}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </ItemDialog>
  )
}

function ringOf({ error, url }: WebPageTrial) {
  if (!error) return 'focus-within:ring-focus'
  return url === null
    ? 'ring-1 ring-inset ring-danger focus-within:ring-danger'
    : 'ring-1 ring-inset ring-warning focus-within:ring-warning'
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="block pb-1.5 text-sm font-medium text-fg-label">
        {label}
      </span>
      {children}
    </label>
  )
}
