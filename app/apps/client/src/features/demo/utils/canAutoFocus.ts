import { isDemoPage } from '../demoPaths'
import { isFramedDemo } from '../service/demoMessages'

/**
 * Whether the page may put the keyboard focus somewhere on its own, without
 * the person having asked for it: everywhere but in the landing page's frames
 * of the demo (`/demo`, `/demo/screen`). Those frames are sandboxed, where the
 * browser refuses such a focus and logs a "focus-without-user-activation"
 * permissions-policy violation for each try.
 */
export function canAutoFocus(): boolean {
  return !(isDemoPage() && isFramedDemo())
}
