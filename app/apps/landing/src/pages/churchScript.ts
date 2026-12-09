import { inlineJson } from './inlineJson'
import {
  CHURCH_BINDINGS_KEY,
  SINGLE_CHURCH_BINDING_KEY,
} from '../../../client/src/features/public-app/service/churchBindingKey'

/**
 * Runs before the first paint: when this browser has a church in the web app
 * (same origin), <html> gets `has-church` and the header offers the
 * dashboard instead of sign-in (styles.css, [data-when]). Only the keys'
 * presence is read, never its tokens. The CSP allows it by its hash.
 */
const KEYS = inlineJson([CHURCH_BINDINGS_KEY, SINGLE_CHURCH_BINDING_KEY])
export const CHURCH_SCRIPT = `try{if(${KEYS}.some(function(k){return localStorage.getItem(k)}))document.documentElement.classList.add('has-church')}catch(e){}`
