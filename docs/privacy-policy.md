# Church Hub privacy policy

*English below, then Romanian. In the app: Settings > Privacy (the usage data part, with its list of events drawn from the code).*

The list of events and properties lives in one place in the code,
`app/apps/client/src/features/analytics/analyticsEvents.ts`; the client cannot send anything else (`sanitizeEvent.ts` drops any other event or property). Keep this file in step with it.

## English

Church Hub can send anonymous usage data so we can see how the app is used, find problems and improve it. It is opt-in: each device asks first, and sends nothing until its user says yes (see [Asking first, and how to stop](#asking-first-and-how-to-stop)). It cannot tell who you are or which church you are.

### What we collect

**From the app window**

| Event | What it means | Sent with it |
| --- | --- | --- |
| `button_pressed` | A button, link, menu item, tab or switch was pressed | `element`, `container`, `role`, `icon`, `feature`, `route` |
| `shortcut_used` | A keyboard shortcut was pressed (never while typing in a field) | `shortcut`, `scope`, `feature`, `route` |
| `$pageview` | A page was opened | `feature`, `route` |
| `$pageleave` | A page was left | `route` |
| `app_started` | The app window started | nothing else |
| `startup_failed` | The app could not reach its server at start | `scope`, `status`, `attempts`, `boot_phase`, `boot_message`, `last_error`, `ever_reachable`, `total_wait_ms`, `user_agent` |
| `$exception` | An error in the app: its message, type and where in the code | `source`, `component` |
| `warning` | A problem that did not stop the app | `message`, `source`, `component` |
| `$snapshot` | A piece of the masked screen recording | nothing else |

**From the app's server**

| Event | What it means | Sent with it |
| --- | --- | --- |
| `app_started` | The server started | nothing else |
| `server_message` | A problem the server noticed | `level`, `message`, `source` |
| `$exception` | An error in the server: its message, type and where in the code | `source` |

**From the desktop app itself** (on a computer, the program that opens the window and starts the server)

| Event | What it means | Sent with it |
| --- | --- | --- |
| `app_started` | The desktop app started | nothing else |
| `$exception` | The desktop app crashed or hit an error, such as its server stopping unexpectedly: its message, type and where in the code | nothing else |

It reads the church computer's answer and the installation's switch from `analytics.json` (see below) before each event, so a change counts at once, even while the server is down, and it never writes that file. It sends nothing before the computer's user said yes. The phone apps send none of these: there, only the app window reports, and only once the phone's user accepted.

**Sent with every event:** `distinct_id` (this device's random id, made once its user said yes; the church computer's windows, server and desktop app all use the computer's), `route`, `install_id` (this installation's random id), `component` (client, server or tauri for the desktop app itself), `runtime` (desktop app or browser), `release` (the app's version), `environment`.

**Device and app:** the operating system and its version, the browser engine and its version, the screen and window size, the app's version and the PostHog library's version.

**Screen recording:** a recording of the app's screen (session replay), to understand problems. Every text and every field is masked: it shows only grey blocks where words were. What people read in an element's attributes (a tooltip, a label, a placeholder) is masked too, links are emptied, the page's address is replaced by its pattern, and the account menu and email addresses are left out whole. Pictures and videos are left out, and so are network requests (their addresses, headers and bodies) and console messages. The projection screens (`/screen/…`) are never recorded, and PostHog is not even started there.

**What each detail means:** `element` is the button's code name (its test id or `data-analytics` name, numbers removed), never its text; `container` the code name of the area around it; `role` the kind of element; `icon` the name of its icon (for example `trash-2`); `feature` the part of the app (songs, bible, schedules…); `route` the page's pattern, like `/songs/$songId`, never the song or the address; `shortcut` the key combination, like `CommandOrControl+K`; `scope` whether it was pressed in the app or in another program.

### Why

To learn which features are used and which are not, to find buttons people press but that do not work, and to fix errors before they are reported.

### Where it goes

To PostHog, in its European Union cloud (Frankfurt, Germany). Nobody else gets it, and it is never sold.

### How long it is kept

As long as PostHog's plan for the project allows: about one year for events and errors, 30 days for screen recordings. Then it is deleted.

### How it stays anonymous

- A phone or browser gets a random id once its user says yes (kept in its own storage); the church computer gets one when its user says yes (kept next to the database, in `analytics.json`, with its answer). A no deletes the id at once, PostHog's own copy included, and a later yes makes a new one. Each installation has another id, in `analytics.json`. None is linked to your name, email, computer name or account. Before this, the server used the computer's name: it no longer does.
- No person profiles are created (`person_profiles: 'never'`, `$process_person_profile: false`), and `identify()` is never called.
- Your IP address is not stored: every event carries `$ip: null`, so PostHog does not fill it in, and `$geoip_disable: true`, so it is not used to find your location. The PostHog project's "Discard client IP data" setting is meant to be on as well.
- Every property, error message and stack trace is scrubbed before it is sent, by one function shared by the app windows and the server (`scrubSecrets.ts`) and the same rules in the desktop app (`scrub.rs`): sign-in links (`/api/auth/user/…`), tokens in links (`#t=`, `#g=`, `#c=`, `#remote=`, `?token=`, `?s=` and any other parameter), `Bearer` and `Authorization` values, cookies, passwords and tokens under any name (`deviceToken`, `auth_token`, `newPassword`…), the secrets in listener, relay and song links (`/listen/…`, `/signal/…`, `/song/…`), API keys, emails, web addresses, IP addresses (also local network ones), user folders (`C:\Users\…`, `/Users/…`, `/home/…`) and, on the web app, the church's address. Pages and the server's requests go as their pattern (`/songs/$songId`, `/api/songs/:id`), never their real address. The server and the desktop app also remove their computer's home folder, computer name and user name.

### What is never collected

The text of buttons and pages, song lyrics, Bible verses, programs and their items, anything you type, file and folder names, names, emails and passwords, your IP address or your network's addresses.

### Asking first, and how to stop

- **Each device asks once:** the desktop app's main window on the church computer, each phone, each browser on the web app. Until its user says yes, the device starts nothing: no PostHog, no events, no errors, no screen recording. "No", or no answer, means nothing is ever sent from it.
- **The church computer answers for itself as a whole:** its main window asks, and its projection and pop-out windows, its server and the desktop app itself follow that answer. The projection screens never ask.
- **A change reaches every open window at once:** a no, or the switch turned off, stops every open window and device right away. A device starts only on an answer its server gave it in that session, never on one saved from before. The errors a device writes to the server's local log are never passed on to PostHog by the server.
- **Changing an answer:** Settings > Privacy > **Share usage data from this device**.
- **The installation's switch:** Settings > Privacy > **Allow anonymous usage data** (on by default, yet each device still asks its user first and sends nothing before its user accepts; needs the right to edit settings). When it is off, no device of this installation sends anything, whatever it answered, and none asks.
- So a device sends only when its own user said yes **and** the switch is on.

### The phone apps (Android and iOS)

The phone app is Church Hub's app window inside a phone app. It has no server of its own: it connects to your church's computer and works with the data there.

- **Camera:** used only to scan the pairing QR code the church computer shows (Settings > Phones). The picture is read on the phone and only the code's text is kept: nothing is recorded, saved or uploaded. You can paste the sign-in link instead.
- **Kept on the phone:** the church computer's address, the sign-in key from the QR code, the details for Access from anywhere, and your preferences (theme, language, layout), in the app's own storage. Uninstalling the app deletes them.
- **Sent to the church computer:** what you do in the app (songs, the Bible, presentations, what is on the screens, the pictures you add to the Gallery), as from any device connected to it. On the church Wi-Fi it goes straight to the computer.
- **From outside the church's network (Access from anywhere):** the phone and the computer first swap their connection details, which include their network addresses, through our signaling relay (`churchhub-backend`, on Cloudflare), which deletes them after 60 seconds. Public STUN servers (Google's and Cloudflare's) tell the phone its internet address. Then the phone talks to the computer over an encrypted WebRTC connection; the relay never sees what goes through it.
- **Usage data:** as in [Asking first, and how to stop](#asking-first-and-how-to-stop): the phone asks you once, and sends the app window's anonymous usage data only if you say yes and the installation's switch is on. The app's native part (the shell around the app window) sends nothing from a phone.
- No ads, no tracking and no account with us: the phone signs in with an account the church computer gives it.

## Română

Church Hub poate trimite date anonime de utilizare, ca să vedem cum este folosită aplicația, să găsim problemele și s-o îmbunătățim. Fiecare dispozitiv te întreabă întâi și nu trimite nimic până nu spui da. Din ele nu se poate afla cine ești sau ce biserică ești.

### Ce colectăm

Aceleași evenimente și detalii ca în tabelele de mai sus (numele lor sunt cele din cod):

- `button_pressed`: a fost apăsat un buton, un link, un element de meniu, o filă sau un comutator.
- `shortcut_used`: a fost apăsată o scurtătură de tastatură (niciodată în timp ce scrii într-un câmp).
- `$pageview` / `$pageleave`: a fost deschisă / părăsită o pagină.
- `app_started`: fereastra aplicației (sau serverul, sau aplicația desktop) a pornit.
- `startup_failed`: la pornire, aplicația nu a putut ajunge la server.
- `$exception`, `warning`, `server_message`: erori și probleme, cu mesajul lor (fără adrese).
- `$snapshot`: o bucată din înregistrarea ecranului, cu textele ascunse.

Cu fiecare eveniment se trimit: id-ul aleatoriu al dispozitivului (creat după ce utilizatorul lui a spus da; ferestrele, serverul și aplicația desktop de pe calculatorul bisericii îl folosesc pe al calculatorului), id-ul aleatoriu al instalării, modelul paginii (de exemplu `/songs/$songId`), versiunea aplicației, sistemul de operare și versiunea lui, motorul browserului, dimensiunea ecranului și a ferestrei.

**Înregistrarea ecranului:** toate textele și toate câmpurile sunt ascunse (în locul cuvintelor apar doar blocuri gri), la fel ce se citește în atributele elementelor (sugestii, etichete, texte de ajutor); linkurile sunt golite, adresa paginii e înlocuită cu modelul ei, iar meniul contului și adresele de e-mail sunt lăsate deoparte cu totul; imaginile și clipurile video sunt lăsate deoparte, la fel cererile din rețea (adresele, antetele și conținutul lor) și mesajele din consolă. Ecranele de proiecție (`/screen/…`) nu sunt înregistrate niciodată.

### De ce

Ca să aflăm ce funcții sunt folosite și care nu, să găsim butoanele apăsate care nu funcționează și să reparăm erorile înainte să ne fie semnalate.

### Unde ajung

La PostHog, în cloudul său din Uniunea Europeană (Frankfurt, Germania). Nimeni altcineva nu le primește și nu sunt vândute niciodată.

### Cât timp sunt păstrate

Cât permite planul PostHog al proiectului: aproximativ un an pentru evenimente și erori, 30 de zile pentru înregistrările ecranului. Apoi sunt șterse.

### Cum rămân anonime

Un dispozitiv primește un id aleatoriu după ce utilizatorul lui spune da; un „nu” îl șterge imediat, cu tot cu copia păstrată de PostHog, iar un „da” de mai târziu creează unul nou. Fiecare instalare are alt id; niciunul nu este legat de numele, e-mailul, numele calculatorului sau contul tău. Nu se creează profiluri de persoane. Adresa ta IP nu este păstrată și nu este folosită ca să afle unde te afli. Din tot ce se trimite (detalii, mesaje de eroare, locul din cod) sunt scoase: linkurile de conectare, tokenurile din linkuri (`#t=`, `?token=` și celelalte), valorile `Bearer` și `Authorization`, cookie-urile, parolele și tokenurile sub orice nume (`deviceToken`, `auth_token`, `newPassword`…), secretele din linkurile de ascultare, de releu și de cântare (`/listen/…`, `/signal/…`, `/song/…`), cheile API, adresele de e-mail, adresele web și IP (și cele din rețeaua locală), folderele utilizatorilor și, în aplicația web, adresa bisericii. Paginile și cererile serverului apar doar ca model (`/songs/$songId`, `/api/songs/:id`), niciodată cu adresa lor reală; serverul și aplicația desktop scot și folderul tău personal, numele calculatorului și numele de utilizator.

### Ce nu colectăm niciodată

Textul butoanelor și al paginilor, versurile cântărilor, versetele biblice, programele și elementele lor, nimic din ce scrii, nume de fișiere și foldere, nume, adrese de e-mail și parole, adresa ta IP sau adresele din rețeaua ta.

### Întâi te întrebăm, și cum oprești trimiterea

- **Fiecare dispozitiv întreabă o singură dată:** fereastra principală a aplicației desktop de pe calculatorul bisericii, fiecare telefon, fiecare browser cu aplicația web. Până nu spui da, dispozitivul nu pornește nimic: nici PostHog, nici evenimente, nici erori, nici înregistrarea ecranului. „Nu” sau niciun răspuns înseamnă că de pe el nu se trimite niciodată nimic.
- **Calculatorul bisericii răspunde pentru tot calculatorul:** întreabă fereastra lui principală, iar ferestrele de proiecție, serverul și aplicația desktop urmează acel răspuns. Ecranele de proiecție nu întreabă niciodată.
- **O schimbare ajunge imediat în toate ferestrele deschise:** un „nu” sau comutatorul oprit opresc pe loc toate ferestrele și dispozitivele deschise. Un dispozitiv pornește doar după ce serverul i-a răspuns în sesiunea aceea, niciodată pe baza unui răspuns salvat dinainte. Erorile pe care un dispozitiv le scrie în jurnalul local al serverului nu sunt trimise mai departe la PostHog de server.
- **Schimbi răspunsul** în Setări > Confidențialitate > **Trimite date de utilizare de pe acest dispozitiv**.
- **Comutatorul instalării:** Setări > Confidențialitate > **Permite date anonime de utilizare** (pornit implicit, dar fiecare dispozitiv tot își întreabă întâi utilizatorul și nu trimite nimic până nu acceptă; trebuie dreptul de a modifica setările). Când e oprit, niciun dispozitiv al instalării nu trimite nimic, orice ar fi răspuns, și niciunul nu mai întreabă.
- Așadar un dispozitiv trimite doar dacă utilizatorul lui a spus da **și** comutatorul e pornit.

### Aplicațiile pentru telefon (Android și iOS)

Aplicația pentru telefon este fereastra Church Hub într-o aplicație de telefon. Nu are server propriu: se conectează la calculatorul bisericii și lucrează cu datele de acolo.

- **Camera:** e folosită doar ca să scanezi codul QR de conectare afișat de calculatorul bisericii (Setări > Telefoane). Imaginea e citită pe telefon și se păstrează doar textul codului: nimic nu e înregistrat, salvat sau trimis. Poți lipi în schimb linkul de conectare.
- **Pe telefon rămân:** adresa calculatorului bisericii, cheia de conectare din codul QR, datele pentru Acces de oriunde și preferințele tale (tema, limba, aranjarea paginilor), în spațiul aplicației. Când dezinstalezi aplicația, se șterg.
- **Ajunge la calculatorul bisericii:** ce faci în aplicație (cântările, Biblia, prezentările, ce e pe ecrane, pozele pe care le adaugi în Galerie), ca de pe orice dispozitiv conectat la el. În rețeaua Wi-Fi a bisericii ajunge direct la calculator.
- **Din afara rețelei bisericii (Acces de oriunde):** telefonul și calculatorul își schimbă întâi datele de conectare, care includ adresele lor din rețea, prin serverul nostru de semnalizare (`churchhub-backend`, pe Cloudflare), care le șterge după 60 de secunde. Serverele STUN publice (ale Google și Cloudflare) îi spun telefonului adresa lui de internet. Apoi telefonul vorbește cu calculatorul printr-o conexiune WebRTC criptată; serverul de semnalizare nu vede ce trece prin ea.
- **Date de utilizare:** ca mai sus, la „Întâi te întrebăm”: telefonul te întreabă o singură dată și trimite datele anonime de utilizare ale ferestrei aplicației doar dacă spui da și comutatorul instalării e pornit. Partea nativă a aplicației (cea din jurul ferestrei) nu trimite nimic de pe telefon.
- Fără reclame, fără urmărire și fără cont la noi: telefonul se conectează cu un cont primit de la calculatorul bisericii.
