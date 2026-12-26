import { ChevronDown } from 'lucide-react'
import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InPhoneTopBarContext } from '~/ui/layout/in-phone-top-bar'
import { MixerPickerPanel } from './MixerPickerPanel'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { consoleTitle } from '../../utils/consoleTitle'
import { useAddMixer } from '../hooks/useAddMixer'
import { useMixers } from '../hooks/useMixers'

/**
 * The mixer in use and its configuration, at the start of the control bar.
 * Opens the picker: the consoles (one connected at a time) and the virtual
 * mixer, each with its saved configurations. A dropdown on a wide screen, a
 * sheet from the bottom on a phone.
 */
export function MixerPicker() {
  const { t } = useTranslation('mixing')
  // On a phone, the line under the page's name.
  const inTopBar = useContext(InPhoneTopBarContext)
  const { status, canSetup } = useMixingConsole()
  const { data: mixers } = useMixers()
  const addMixer = useAddMixer()
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const state = status?.state ?? 'disconnected'
  const active = mixers?.find((mixer) => mixer.active)
  const connected = status?.console
  const name =
    active?.name ??
    (connected ? consoleTitle(connected, t) : t('bar.noConsole'))
  const configuration = active?.configurations.find(
    (c) => c.id === active.activeConfigId,
  )

  useEffect(() => {
    if (!isOpen) return
    // A row's menu and the switch preview open over the page: clicks there stay in the picker.
    const isInside = (target: EventTarget | null) =>
      target instanceof Element &&
      (rootRef.current?.contains(target) ||
        target.closest('[role="menu"], dialog') !== null)
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape' || document.querySelector('dialog[open]'))
          return
        triggerRef.current?.focus()
        setIsOpen(false)
      } else if (!isInside(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [isOpen])

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        data-tooltip={t(`state.${state}`)}
        aria-label={t('bar.consoleLabel', { name, state: t(`state.${state}`) })}
        data-testid="mixing-console-badge"
        data-state={state}
        className={`flex min-w-0 items-center focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          inTopBar
            ? // The bar's whole height takes the tap, the page's name too.
              'relative h-4 max-w-full gap-1.5 rounded-sm text-xs text-fg-hint after:absolute after:inset-x-0 after:-top-[31px] after:h-14'
            : 'h-8 max-w-96 gap-2 rounded-lg px-2 text-sm text-fg hover:bg-hover'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${state === 'connected' ? 'bg-ok' : 'bg-fg-hint'}`}
        />
        <span
          className={
            inTopBar ? 'truncate' : 'max-w-48 shrink-0 truncate font-medium'
          }
        >
          {name}
        </span>
        {connected?.kind === 'practice' && !inTopBar && (
          <span className="shrink-0 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint">
            {t('bar.practice')}
          </span>
        )}
        {configuration && (
          <span
            data-testid="mixer-picker-configuration"
            className="min-w-0 truncate text-fg-label max-md:hidden"
          >
            {configuration.name}
            {active && active.editedSince > 0 && (
              <span className="text-fg-hint"> · {t('mixers.edited')}</span>
            )}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-3.5 w-3.5 shrink-0 text-fg-hint"
        />
      </button>
      {isOpen && (
        // On a phone the picker is a sheet over a dimmed page; a tap there closes it.
        <div
          aria-hidden="true"
          onPointerDown={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      {isOpen && (
        <MixerPickerPanel
          id={panelId}
          mixers={mixers ?? []}
          onAdd={
            canSetup
              ? () => {
                  setIsOpen(false)
                  addMixer()
                }
              : undefined
          }
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  )
}
