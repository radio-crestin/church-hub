import { CircleAlert, Copy, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { MixingNotice } from '../../../components/MixingNotice'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type { PlaybookSummary } from '../../playbookTypes'

interface PlaybookActionsProps {
  playbook: PlaybookSummary
  onEdit: () => void
  /** Opens another playbook (the copy just made). */
  onOpen: (id: string) => void
  /** Leaves the playbook as it is deleted (the list follows once the server says so). */
  onDeleted: () => void
}

type Confirming = 'reset' | 'delete' | null

/**
 * What a person may do with a playbook: Edit, Duplicate, Reset a customized
 * one to its built-in, Delete their own, and Keep their version when the
 * built-in changed after they customized it.
 */
export function PlaybookActions({
  playbook,
  onEdit,
  onOpen,
  onDeleted,
}: PlaybookActionsProps) {
  const { t } = useTranslation('mixing')
  const [confirming, setConfirming] = useState<Confirming>(null)
  const duplicate = useMixingToolAction<{ id: string }, PlaybookSummary>(
    'playbooks',
    'app_duplicate_playbook',
  )
  const reset = useMixingToolAction<{ id: string }>(
    'playbooks',
    'app_reset_playbook',
  )
  const keep = useMixingToolAction<{ id: string }>(
    'playbooks',
    'app_keep_customized_playbook',
  )
  const remove = useMixingToolAction<{ id: string }>(
    'playbooks',
    'app_delete_playbook',
  )
  const { id } = playbook
  const error = [duplicate, reset, keep, remove].find((action) => action.error)
    ?.error?.message

  return (
    <div className="flex flex-col gap-3">
      {playbook.builtinChanged && (
        <MixingNotice
          testId="mixing-playbook-builtin-changed"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => keep.mutate({ id })}
              data-testid="mixing-playbook-keep"
              className="max-md:h-11"
            >
              {t('agents.playbooks.keep')}
            </Button>
          }
        >
          {t('agents.playbooks.builtinChangedHint')}
        </MixingNotice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={onEdit}
          data-testid="mixing-playbook-edit"
          className="max-md:h-11"
        >
          <Pencil aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          {t('agents.playbooks.edit')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={duplicate.isPending}
          onClick={() =>
            duplicate.mutate({ id }, { onSuccess: (copy) => onOpen(copy.id) })
          }
          data-testid="mixing-playbook-duplicate"
          className="max-md:h-11"
        >
          <Copy aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          {t('agents.playbooks.duplicate')}
        </Button>
        {playbook.source === 'customized' && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirming('reset')}
            data-testid="mixing-playbook-reset"
            className="max-md:h-11"
          >
            <RotateCcw
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4"
            />
            {t('agents.playbooks.reset')}
          </Button>
        )}
        {playbook.source === 'user' && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirming('delete')}
            data-testid="mixing-playbook-delete"
            className="max-md:h-11"
          >
            <Trash2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('agents.playbooks.delete')}
          </Button>
        )}
      </div>
      {error && (
        <MixingNotice icon={CircleAlert} testId="mixing-playbook-action-error">
          {error}
        </MixingNotice>
      )}
      <ConfirmModal
        isOpen={confirming === 'reset'}
        title={t('agents.playbooks.confirmReset.title', {
          title: playbook.title,
        })}
        message={t('agents.playbooks.confirmReset.message')}
        confirmLabel={t('agents.playbooks.reset')}
        variant="danger"
        testId="mixing-playbook-confirm-reset"
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null)
          reset.mutate({ id })
        }}
      />
      <ConfirmModal
        isOpen={confirming === 'delete'}
        title={t('agents.playbooks.confirmDelete.title', {
          title: playbook.title,
        })}
        message={t('agents.playbooks.confirmDelete.message')}
        confirmLabel={t('agents.playbooks.delete')}
        variant="danger"
        testId="mixing-playbook-confirm-delete"
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null)
          remove.mutate({ id })
          onDeleted()
        }}
      />
    </div>
  )
}
