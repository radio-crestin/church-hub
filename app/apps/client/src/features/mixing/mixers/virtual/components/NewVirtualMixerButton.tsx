import { Plus } from 'lucide-react'
import { type ComponentProps, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NewVirtualMixerDialog } from './NewVirtualMixerDialog'
import { useOpenVirtualMixer } from '../hooks/useOpenVirtualMixer'

type NewVirtualMixerButtonProps = Pick<
  ComponentProps<typeof Button>,
  'variant' | 'size' | 'className'
>

/** "New virtual mixer": opens the window that makes one, then its desk. For who may set mixers up. */
export function NewVirtualMixerButton(props: NewVirtualMixerButtonProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const openMixer = useOpenVirtualMixer()
  return (
    <>
      <Button
        {...props}
        onClick={() => setIsOpen(true)}
        data-testid="new-virtual-mixer-open"
      >
        <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
        {t('virtual.new.title')}
      </Button>
      {isOpen && (
        <NewVirtualMixerDialog
          onClose={() => setIsOpen(false)}
          onCreated={(id) => {
            setIsOpen(false)
            openMixer(id)
          }}
        />
      )}
    </>
  )
}
