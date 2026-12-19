import { useInfo } from '../../hooks/useInfoLine'
import { EFFECT_DRAG_TYPE } from '../constants'

interface EffectBrowserItemProps {
  /** The effect's id: a built-in one ("plate") or an installed plug-in's ("vst3:…"). */
  effect: string
  name: string
  /** Its format on the right ("VST3"); none for a built-in one, listed under its kind. */
  tag?: string
  /** What it does, for the info line. */
  info: string
  disabled: boolean
  onAdd: () => void
}

/** A browser row: click it (or Enter) to add the effect to the chosen slot, or drag it onto any slot. */
export function EffectBrowserItem({
  effect,
  name,
  tag,
  info,
  disabled,
  onAdd,
}: EffectBrowserItemProps) {
  const infoProps = useInfo(info)
  return (
    <li>
      <button
        type="button"
        draggable={!disabled}
        disabled={disabled}
        onDragStart={(event) => {
          event.dataTransfer.setData(EFFECT_DRAG_TYPE, effect)
          event.dataTransfer.effectAllowed = 'copy'
        }}
        onClick={onAdd}
        data-testid={`hostfx-browser-${effect}`}
        {...infoProps}
        className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-body hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 max-lg:h-11"
      >
        <span className="min-w-0 flex-1 truncate">{name}</span>
        {tag && <span className="shrink-0 text-xs text-fg-hint">{tag}</span>}
      </button>
    </li>
  )
}
