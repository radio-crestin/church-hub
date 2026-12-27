import { type DependencyList, useEffect, useRef } from 'react'

/**
 * An effect for what must happen once per change: filling a form from the
 * saved value, answering a request. Every effect runs again when its page,
 * kept while hidden (features/kept-pages), comes back; this one only if one
 * of `deps` changed meanwhile, so it never undoes what the user did since. It
 * has no cleanup: what must stop with the page belongs in `useEffect`.
 */
export function useEffectOnChange(run: () => void, deps: DependencyList) {
  const last = useRef<DependencyList | null>(null)
  useEffect(() => {
    const isSame = last.current?.every((dep, i) => Object.is(dep, deps[i]))
    if (isSame) return
    last.current = deps
    run()
  }, deps)
}
