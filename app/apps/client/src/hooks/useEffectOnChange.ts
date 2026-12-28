import { type DependencyList, useEffect, useRef } from 'react'

/**
 * An effect for what must happen once per change: filling a form from the
 * saved value, answering a request. Every effect runs again when its page,
 * kept while hidden (features/kept-pages), comes back; this one only if one
 * of `deps` changed meanwhile, so it never undoes what the user did since (a
 * list scrolled on from the live row). A cleanup it returns ends it with the
 * page for good: what must go on after belongs in `useEffect`.
 */
export function useEffectOnChange(
  run: () => void | (() => void),
  deps: DependencyList,
) {
  const last = useRef<DependencyList | null>(null)
  useEffect(() => {
    const isSame = last.current?.every((dep, i) => Object.is(dep, deps[i]))
    if (isSame) return
    last.current = deps
    return run()
  }, deps)
}
