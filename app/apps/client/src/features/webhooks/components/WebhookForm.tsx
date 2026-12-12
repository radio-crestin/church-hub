import { useNavigate } from '@tanstack/react-router'
import { Link2, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingField } from '~/features/livestream/components/settings-page/SettingField'
import { SettingFieldRow } from '~/features/livestream/components/settings-page/SettingFieldRow'
import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { WebhookDeliveries } from './WebhookDeliveries'
import { WebhookEnabledSwitch } from './WebhookEnabledSwitch'
import { WebhookEventsChecklist } from './WebhookEventsChecklist'
import { WebhookSecretField } from './WebhookSecretField'
import { useWebhookMutations } from '../hooks/useWebhookMutations'
import type { Webhook } from '../types'
import { missingWebhookField } from '../utils/missingWebhookField'

const FORM_ID = 'webhook-form'

/** A webhook's name, URL, secret and events; null adds a new one. */
export function WebhookForm({ webhook }: { webhook: Webhook | null }) {
  const { t } = useTranslation('webhooks')
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { save, remove } = useWebhookMutations()
  const [name, setName] = useState(webhook?.name ?? '')
  const [url, setUrl] = useState('')
  const [secret, setSecret] = useState('')
  const [events, setEvents] = useState<string[]>(webhook?.events ?? [])
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  // The saved URL never comes back: an empty field keeps it.
  const changesUrl = url.trim() !== ''
  const keepsSaved = !!webhook?.hasSecret && !changesUrl
  const needsAgain = !!webhook?.hasSecret && changesUrl
  const missing = missingWebhookField({
    name,
    url,
    hasUrl: !!webhook?.hasUrl,
    secret,
    events,
    needsSecretAgain: needsAgain,
  })
  const hasUnsavedChanges =
    !webhook ||
    name !== webhook.name ||
    changesUrl ||
    secret !== '' ||
    events.length !== webhook.events.length ||
    events.some((event) => !webhook.events.includes(event))
  const backToList = () => navigate({ to: '/settings/webhooks' })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      const saved = await save.mutateAsync({
        id: webhook?.id,
        input: { name, url, secret, events },
      })
      // As the server saved them (it trims the name): nothing left unsaved.
      setName(saved.name)
      setEvents(saved.events)
      setUrl('')
      setSecret('')
      showToast(webhook ? t('form.saved') : t('form.added'), 'success')
      if (!webhook) {
        navigate({
          to: '/settings/webhooks/$webhookId',
          params: { webhookId: saved.id },
          replace: true,
        })
      }
    } catch (error) {
      showToast(
        t('form.saveFailed', { error: (error as Error).message }),
        'error',
      )
    }
  }

  const confirmDelete = async () => {
    if (!webhook) return
    try {
      await remove.mutateAsync(webhook.id)
      showToast(t('form.deleted'), 'success')
      backToList()
    } catch (error) {
      setConfirmingDelete(false)
      showToast(
        t('form.deleteFailed', { error: (error as Error).message }),
        'error',
      )
    }
  }

  return (
    <SettingsSubpage
      title={webhook?.name ?? t('form.newTitle')}
      description={t('form.description')}
      testId="webhook-settings-page"
      actions={webhook && <WebhookEnabledSwitch webhook={webhook} labelled />}
      footer={
        <>
          {webhook && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              {t('form.delete')}
            </Button>
          )}
          {missing && (
            <p className="text-xs text-fg-hint" data-testid="webhook-missing">
              {t(`form.missing.${missing}`)}
            </p>
          )}
          <Button type="button" variant="secondary" onClick={backToList}>
            {t('form.cancel')}
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            disabled={missing !== null || save.isPending}
          >
            {save.isPending ? t('form.saving') : t('form.save')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
        <SettingsSection
          title={t('form.destination.title')}
          icon={Link2}
          testId="webhook-destination"
        >
          <SettingFieldRow>
            <SettingField
              label={t('form.name.label')}
              description={t('form.name.hint')}
            >
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('form.name.placeholder')}
                  required
                  data-testid="webhook-name"
                />
              )}
            </SettingField>
            <SettingField
              label={t('form.url.label')}
              description={
                webhook?.hasUrl ? t('form.url.hintSaved') : t('form.url.hint')
              }
            >
              {(id) => (
                <Input
                  id={id}
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={webhook?.maskedUrl ?? t('form.url.placeholder')}
                  required={!webhook?.hasUrl}
                  autoComplete="off"
                  spellCheck={false}
                  data-testid="webhook-url"
                />
              )}
            </SettingField>
          </SettingFieldRow>
          <WebhookSecretField
            value={secret}
            onChange={setSecret}
            keepsSaved={keepsSaved}
            needsAgain={needsAgain}
          />
        </SettingsSection>
        <WebhookEventsChecklist selected={events} onChange={setEvents} />
      </form>
      {webhook && (
        <WebhookDeliveries
          webhookId={webhook.id}
          testBlockedBy={
            !webhook.hasUrl
              ? 'noUrl'
              : hasUnsavedChanges
                ? 'unsavedChanges'
                : null
          }
        />
      )}
      <ConfirmModal
        isOpen={confirmingDelete}
        title={t('form.deleteTitle')}
        message={t('form.deleteMessage', { name: webhook?.name })}
        confirmLabel={t('form.delete')}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmingDelete(false)}
        variant="danger"
        isLoading={remove.isPending}
        testId="webhook-delete-confirm"
      />
    </SettingsSubpage>
  )
}
