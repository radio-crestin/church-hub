import {
  AArrowDown,
  AArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ClipboardPaste,
  CornerDownLeft,
  type LucideIcon,
  Paperclip,
} from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

/** The keys a phone's keyboard lacks; arrows follow the program's cursor mode. */
const KEYS: { key: string; data: string; icon?: LucideIcon; arrow?: string }[] =
  [
    { key: 'esc', data: '\x1b' },
    { key: 'tab', data: '\t' },
    { key: 'up', data: '\x1b[A', icon: ArrowUp, arrow: 'A' },
    { key: 'down', data: '\x1b[B', icon: ArrowDown, arrow: 'B' },
    { key: 'left', data: '\x1b[D', icon: ArrowLeft, arrow: 'D' },
    { key: 'right', data: '\x1b[C', icon: ArrowRight, arrow: 'C' },
    { key: 'enter', data: '\r', icon: CornerDownLeft },
    { key: 'shiftTab', data: '\x1b[Z' },
  ]

interface TerminalKeyBarProps {
  /** Ctrl is armed: the next typed key goes with Ctrl. */
  ctrl: boolean
  onCtrl: (armed: boolean) => void
  onSend: (data: string) => void
  /** The program asked for application cursor keys (`ESC O A`). */
  appCursor: () => boolean
  onPaste: () => void
  /** Files chosen from the phone, given to the terminal as dropped ones. */
  onAttach: (files: File[]) => void
  onZoom: (delta: number) => void
}

/**
 * Under the terminal on a phone (AI Mixing's TerminalKeyBar): Ctrl as a
 * one-shot modifier, Esc, Tab, the arrows and Enter first, then Shift Tab,
 * Paste, Attach a file and the text size, wrapping onto a second row rather than hiding
 * any; each a 44px target that never takes focus from the terminal.
 */
export function TerminalKeyBar({
  ctrl,
  onCtrl,
  onSend,
  appCursor,
  onPaste,
  onAttach,
  onZoom,
}: TerminalKeyBarProps) {
  const { t } = useTranslation('mixing')
  const picker = useRef<HTMLInputElement>(null)
  return (
    <div
      role="toolbar"
      aria-label={t('terminals.keys.label')}
      data-testid="mixing-terminal-keys"
      className="flex shrink-0 flex-wrap items-center gap-1 border-t border-line bg-panel px-1.5 py-1"
    >
      <Key
        label={t('terminals.keys.ctrl')}
        text="Ctrl"
        pressed={ctrl}
        onPress={() => onCtrl(!ctrl)}
      />
      {KEYS.map(({ key, data, icon, arrow }) => (
        <Key
          key={key}
          label={t(`terminals.keys.${key}`)}
          text={key === 'shiftTab' ? '⇧Tab' : key === 'esc' ? 'Esc' : 'Tab'}
          icon={icon}
          onPress={() => onSend(arrow && appCursor() ? `\x1bO${arrow}` : data)}
        />
      ))}
      <Key
        label={t('terminals.keys.paste')}
        icon={ClipboardPaste}
        onPress={onPaste}
      />
      <Key
        label={t('terminals.keys.attach')}
        icon={Paperclip}
        onPress={() => picker.current?.click()}
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        data-testid="mixing-terminal-attach"
        onChange={(event) => {
          onAttach(Array.from(event.target.files ?? []))
          event.target.value = ''
        }}
      />
      <Key
        label={t('terminals.keys.smaller')}
        icon={AArrowDown}
        onPress={() => onZoom(-1)}
      />
      <Key
        label={t('terminals.keys.larger')}
        icon={AArrowUp}
        onPress={() => onZoom(1)}
      />
    </div>
  )
}

interface KeyProps {
  label: string
  text?: string
  icon?: LucideIcon
  pressed?: boolean
  onPress: () => void
}

function Key({ label, text, icon: Icon, pressed, onPress }: KeyProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      // Taking focus would close the phone's keyboard.
      onPointerDown={(event) => event.preventDefault()}
      onClick={onPress}
      className={`h-11 min-w-11 shrink-0 rounded-lg px-2.5 text-sm font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        pressed
          ? 'bg-selected text-fg ring-1 ring-inset ring-focus'
          : 'bg-field text-fg-label active:bg-hover'
      }`}
    >
      {Icon ? (
        <Icon size={16} strokeWidth={1.5} className="mx-auto" aria-hidden />
      ) : (
        text
      )}
    </button>
  )
}
