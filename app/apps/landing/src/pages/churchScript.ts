import { CHURCH_BINDING_KEY } from '../../../client/src/features/public-app/service/churchBindingKey'

/**
 * Runs before the first paint: when this browser has a church in the web app
 * (same origin), <html> gets `has-church` and the header offers the
 * dashboard instead of sign-in (styles.css, [data-when]). Only the key's
 * presence is read, never its tokens. The CSP allows it by its hash.
 */
export const CHURCH_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(CHURCH_BINDING_KEY)}))document.documentElement.classList.add('has-church')}catch(e){}`
