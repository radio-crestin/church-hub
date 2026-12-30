# The church network, encrypted

Everything another device sends to the church computer or gets from it is encrypted: over the internet through the hub, and on the church's own network too (CH-443). The one exception is a livestream screen for OBS. No certificate to buy, no web address per church, no browser warning to click away.

## The ways in

| Who | Opens | How it is encrypted | Terminals |
| --- | --- | --- | --- |
| A phone or computer with a new code | `https://hub.radiocrestin.ro/pair#…`, then `/pc/<id>/` | The hub's page (https), then WebRTC to the computer, straight on the church network or through the relay | yes |
| The phone app | itself | WebRTC to the computer | yes |
| A browser at the computer's own address, an old QR code, an old bookmark | `http://<computer>:3000` | The app's own files come unencrypted; everything after goes inside WebRTC | no |
| A program with an API key | `https://<computer>:3443` | https, with the computer's own certificate | no |
| OBS on another computer | `http://<computer>:3000/screen/<id>` | Not: read only, and only what is on the livestream | no |

Pages on the church computer itself are not on the network, and work as before.

## The direct link

The computer makes one certificate, once, and keeps it as a server secret (`direct_link_identity`, `docs/secrets-at-rest.md`). A browser can't be told to trust such a certificate for a page, but it can for a WebRTC connection: the page names the fingerprint, and the browser refuses any other computer.

- `GET /api/direct-link` answers how to call: the computer's network addresses, the UDP port (the server's own number), an ICE name and password, and the certificate's fingerprint.
- The page writes the computer's WebRTC answer itself (`openDirectTunnel.ts`), so nobody has to introduce the two: no relay, no internet.
- A device that also knows the relay calls it only when the direct way failed or isn't open within 0.4 s (`openComputerTunnel.ts`): at church the hub hears nothing.
- The computer listens on that one UDP port (`service/direct-link/openFront.ts`), and hands each device to a WebRTC connection of its own.
- Introduced by the relay instead, the device checks the answer it is handed (`requireComputer` in `openTunnel.ts`): every certificate it names, by whatever hash, must be that one.
- Inside runs the same tunnel phones use from anywhere (`features/remote-access/tunnel/`): `fetch` and `WebSocket` go through it. What a page would load by an address (an `<iframe>`, `EventSource`) can't, and is read with `fetch` instead.

At most 80 devices at once this way; 40 of them, and 6 opening, from one address.

### What waits for a device

A device that goes says nothing (its Wi-Fi lost, its battery empty), and one with a weak Wi-Fi takes less than it is sent. Neither costs the others or the slides anything, on the direct link as through the hub:

- **Waiting costs no time.** A message that waits in the WebRTC library (werift) is looked at once, when it leaves. The library woke every waiting one at each new packet: with sound for a gone listener the server stood still for seconds. The fix is ours to carry in `app/patches/werift@0.22.9.patch` until we take a werift that has it (0.29).
- **Little waits.** The channel takes about 16 KB; past it large files hold back, and each live page has its own queue on this computer (`service/remote-access/pageOutbox.ts`). What is quick (the pages, short answers, the answer to a click) takes turns among itself, and with the pieces of longer answers (`openDeviceLink.ts`), so a slide or a click's answer waits for a few pieces, however many files are asked. Whoever sends to a page asks how much waits for it (`websocket/waitingBytes.ts`): the page's own socket ends inside this computer and is always empty, so the queue says it (`linkSockets.ts`). Past its limit, sound and meters are thrown away, a picture skips to its next whole frame, a terminal is closed and opens again where it was, and the slides' state waits as one message, the newest, and goes before the next meters (`websocket/sendToClient.ts`). A page that lets 16 MB wait all the same is closed and opens again; a device that lets 32 MB of answers wait is cut off.
- **Little is read ahead.** At most 8 of a device's requests to read are under way at once, and 24 of those that change something (`turns.ts`); a long answer (a picture, a video, live events) gives its place back, up to 128 of them for all devices together (`longAnswers.ts`), so a page full of pictures still gets the rest of what it asks. A large answer for an old phone app goes one at a time. What goes out in one round of the event loop has a limit for all devices together (`roundShare.ts`). So a device on a fast network, or one that asks for file after file and takes none, leaves the slides their time.
- **No device takes the others' places.** The link asks this server through `node:http` (`askServer.ts`), never `fetch`: Bun has 256 of those under way at once for the whole server, and one device that took nothing held them all. The listener they go to has no idle limit, or a file for a slow device broke off after ten seconds without a move.
- **One device's words are never another's request.** Each device has connections of its own to this server, every body is sent with its length or in chunks, and what the device says about the connection (`DROPPED_HEADERS`) or a body on a GET is left out. Otherwise the end of one device's request could begin the next one's, with that one's sign-in. `e2e/remote-access-own-answers.api.spec.ts` tries it.
- **A gone device is let go** about 30 seconds after its last answer, as browsers do (RFC 7675): by the direct link's port (`openFront.ts`), and for one through the hub by `service/signaling/closeWhenGone.ts`. One that is back sooner goes on.

## The door

`http/lan-door/` looks at every request from another device that came unencrypted, before anything else does. It answers:

- the app's own files, the same for every church;
- `/health` and `/api/direct-link`;
- a sign-in link's page, and the one move of a cookie kept from before;
- a livestream screen's reads.

Everything else gets 403 `encrypted_only`. `e2e/lan-door.api.spec.ts` tries every address in the OpenAPI spec, so a new route is closed until someone opens it on purpose.

### Live pictures

A page behind the link never lets the browser itself ask the computer for something (an `<img>`, an XMLHttpRequest, an iframe): that would go outside, with the sign-in in its address. `reachedDirectly()` is false there, also while the link reconnects. A shared screen's or a web page's picture comes in its one stream (`inBandQuery.ts`, the server's `inBandViewer.ts`): H.264, or JPEG frames one at a time, each asked for once the last is drawn (`next`).

### The livestream screen

OBS can't open the link, so a screen of type *livestream* is read as it is (`streamScreenDoor.ts`, `service/stream-screens/`). It gets the slide on the stream (and the next one, if the screen shows it), its look, the media on it, and the picture of a shared screen or a web page while it is on the screens. Hidden, both close for it at once, and shown again they begin with a new picture, never one from before. The page has no sign-in, whoever is signed in in the same browser (`withholdUserToken`). Never the notes, the rest of the program, another screen, or a name. Its live updates carry the same and take no command. With no livestream screen, none of it is open.

A new field of what is shown stays out until it is added to `SHOWN` in `streamView.ts`.

## Sign-ins

What crossed the network before the update may have been copied, so a sign-in is one of two kinds:

- **Whole**: from a new code, or on the church computer itself. It does all its account may.
- **Open** (`openSignIn`): from an old QR code, a network link, a network code, or a password on another device (passwords crossed the network readable before). It does the same, except that it never opens a terminal, never runs other code on the computer or reads its files (plug-ins, Python packages: to the mixing tools it is no administrator, `callerOf`, and hears why, `refuseCopiedSignIn`), and never makes or shows another sign-in. The log masks every sign-in (`maskSignIns.ts`): a refused address may hold one, and this sign-in may read the log.

| Token | What | Kept |
| --- | --- | --- |
| `usr_` | An account's own | The account; a new one is made once, at the update |
| `pag_` | A device's own, open | `device_sign_ins`, only its hash; gone after a year unused |
| `cod_` | A network code, 10 minutes | Memory |
| `acc_` | A network access link | `access_links`; what it signed in ends with it |

- **At the update**, every account gets a new token if the network had been let in. The old one goes on as an open sign-in, so no phone, bookmark or printed code stops working.
- **On the church computer itself** nothing crossed the network: its windows get the new token by themselves (`signInRenewedHere.ts`).
- **An account's token seen unencrypted** later (an old phone app) is turned into an open one the same way.
- **Settings › Phones** says how many old codes still work and stops them all with one button.

## Codes

Settings › Phones shows one code. It opens the hub's `/pair` page, with everything after the `#`, which no browser sends: the sign-in, the relay's room, the computer's addresses and its fingerprint. A computer this browser never connected to, or another person's code there, is asked about first (`askToPair`): anyone can send such a link. The browser then keeps them for `/pc/<id>/`, and the code of every page (`keepEveryPage`), so the day the church has no internet it opens by itself, on any page.

With no internet at the computer, or "Access from anywhere" off, the code is the network's own (`http://<computer>:3000/open-link#t=cod_…`).

## Programs

A script that called `http://<computer>:3000/api/…` from another computer now gets 403, which says where to go: the same path on `https://<computer>:3443` (the server's port + 443). The certificate is the computer's own, so the program is told which one to trust: the SHA-256 in `link.fingerprint`, read on the church computer at `http://localhost:3000/api/direct-link` while signed in. This prints the one a computer shows:

```bash
openssl s_client -connect <computer>:3443 </dev/null | openssl x509 -noout -fingerprint -sha256
```

On the church computer itself, `http://localhost:3000` stays.

## Firewall

Let in TCP 3000 (the page), UDP 3000 (the link) and TCP 3443 (programs).
