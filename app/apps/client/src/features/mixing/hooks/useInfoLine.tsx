import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

interface InfoLineValue {
  /** What the control under the pointer or with focus does; null: nothing to explain. */
  text: string | null
  show: (text: string | null) => void
}

const InfoLineContext = createContext<InfoLineValue>({
  text: null,
  show: () => undefined,
})

/** The workspace's info line: the one place a control explains itself. */
export function InfoLineProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null)
  const value = useMemo(() => ({ text, show: setText }), [text])
  return (
    <InfoLineContext.Provider value={value}>
      {children}
    </InfoLineContext.Provider>
  )
}

export function useInfoLineText(): string | null {
  return useContext(InfoLineContext).text
}

/**
 * Props that put a control's explanation on the info line while it is under
 * the pointer or has focus: "High-pass: removes rumble below this frequency.
 * 80 Hz. Drag, or type a value."
 */
export function useInfo(text: string) {
  const { show } = useContext(InfoLineContext)
  const on = useCallback(() => show(text), [show, text])
  const off = useCallback(() => show(null), [show])
  return useMemo(
    () => ({
      onPointerEnter: on,
      onPointerLeave: off,
      onFocus: on,
      onBlur: off,
    }),
    [on, off],
  )
}
