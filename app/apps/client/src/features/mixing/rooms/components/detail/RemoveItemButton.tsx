import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'

interface RemoveItemButtonProps {
  label: string
  question: string
  onConfirm: () => void
  pending: boolean
  testId: string
}

/** Removing a speaker or a mic position, after a question. */
export function RemoveItemButton({
  label,
  question,
  onConfirm,
  pending,
  testId,
}: RemoveItemButtonProps) {
  const { t } = useTranslation('mixing')
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="self-start max-md:h-11"
        onClick={() => setAsking(true)}
        data-testid={testId}
      >
        <Trash2 aria-hidden strokeWidth={1.5} className="h-4 w-4" />
        {label}
      </Button>
      <ConfirmModal
        isOpen={asking}
        title={label}
        message={question}
        confirmLabel={t('rooms.actions.remove')}
        variant="danger"
        isLoading={pending}
        onConfirm={() => {
          setAsking(false)
          onConfirm()
        }}
        onCancel={() => setAsking(false)}
        testId={`${testId}-confirm`}
      />
    </>
  )
}
