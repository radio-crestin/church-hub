import { pageTokens } from '../../pageStyles/pageTokens'
import { emailPageScript } from './emailPageScript'

const styles = `
${pageTokens}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--app);color:var(--body);font:14px/20px Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:360px;display:grid;gap:16px;padding:24px;border-radius:12px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line)}
h1{margin:0;color:var(--fg);font-size:18px;line-height:28px;font-weight:600}
.brand{margin:0 0 -12px;color:var(--hint);font-size:12px;line-height:16px}
form{display:grid;gap:12px}
label{display:grid;gap:4px;color:var(--label);font-size:12px;line-height:16px}
input{height:40px;padding:0 12px;border:0;border-radius:10px;background:var(--field);color:var(--fg);font:inherit;font-size:16px}
input:focus{outline:none;box-shadow:inset 0 0 0 1px var(--focus)}
#code{letter-spacing:.3em;font-variant-numeric:tabular-nums}
button{height:40px;padding:0 12px;border:0;border-radius:8px;font:inherit;cursor:pointer}
.primary{background:var(--primary);color:var(--on-primary)}
.primary:hover{background:var(--primary-hover)}
.quiet{height:32px;background:transparent;color:var(--label)}
.quiet:hover{background:var(--hover);color:var(--fg)}
.row{display:flex;flex-wrap:wrap;gap:8px}
button:disabled,input:disabled{opacity:.5;cursor:not-allowed}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
p{margin:0}
#error{color:var(--fg);padding:8px 12px;border-radius:8px;background:var(--field)}
[hidden]{display:none!important}
`

/**
 * The page a person signs in on with a code sent to their email, for any
 * sign-in this backend runs (the PC's, the web app's, a deletion's
 * confirmation): one static document, styles and script under the
 * response's CSP nonce, DESIGN.md's tokens in both themes, its texts in
 * English and Romanian (namespace "accounts").
 */
export function emailPage(nonce: string, flow: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Church Hub</title>
<style nonce="${nonce}">${styles}</style>
</head>
<body data-flow="${flow}">
<main>
<p class="brand">Church Hub</p>
<h1 data-t="title"></h1>
<p id="error" role="alert" hidden></p>
<form id="email-form" data-testid="email-sign-in-form">
<label><span data-t="emailLabel"></span><input id="email" type="email" name="email" autocomplete="email" required></label>
<button class="primary" type="submit" data-t="sendCode"></button>
</form>
<form id="code-form" data-testid="email-code-form" hidden>
<p id="sent-to"></p>
<label><span data-t="codeLabel"></span><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
<button class="primary" type="submit" data-t="signIn"></button>
<div class="row"><button class="quiet" type="button" id="resend" data-t="resend"></button><button class="quiet" type="button" id="other-email" data-t="otherEmail"></button></div>
</form>
</main>
<script nonce="${nonce}">${emailPageScript}</script>
</body>
</html>`
}
