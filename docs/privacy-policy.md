# Church Hub privacy policy

*English below, then Romanian. In the app: Settings > Privacy (the usage data part, with its list of events drawn from the code). Each language ends with what your Church Hub account keeps.*

The list of events and properties lives in one place in the code,
`app/apps/client/src/features/analytics/analyticsEvents.ts`; the client cannot send anything else (`sanitizeEvent.ts` drops any other event or property). Keep this file in step with it.

## English

Church Hub sends anonymous usage data so we can see how the app is used, find problems and improve it. It cannot tell who you are or which church you are.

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

**Sent with every event:** `distinct_id` (this device's random id), `route`, `install_id` (this installation's random id), `component` (client or server), `runtime` (desktop app or browser), `release` (the app's version), `environment`.

**Device and app:** the operating system and its version, the browser engine and its version, the screen and window size, the app's version and the PostHog library's version.

**Screen recording:** a recording of the app's screen (session replay), to understand problems. Every text and every field is masked: it shows only grey blocks where words were. Pictures and videos are left out. The projection screens (`/screen/…`) are never recorded, and PostHog is not even started there.

**What each detail means:** `element` is the button's code name (its test id or `data-analytics` name, numbers removed), never its text; `container` the code name of the area around it; `role` the kind of element; `icon` the name of its icon (for example `trash-2`); `feature` the part of the app (songs, bible, schedules…); `route` the page's pattern, like `/songs/$songId`, never the song or the address; `shortcut` the key combination, like `CommandOrControl+K`; `scope` whether it was pressed in the app or in another program.

### Why

To learn which features are used and which are not, to find buttons people press but that do not work, and to fix errors before they are reported.

### Where it goes

To PostHog, in its European Union cloud (Frankfurt, Germany). Nobody else gets it, and it is never sold.

### How long it is kept

As long as PostHog's plan for the project allows: about one year for events and errors, 30 days for screen recordings. Then it is deleted.

### How it stays anonymous

- Each device gets a random id (kept in the browser's storage), and each installation another one (kept next to the database, in `analytics.json`); neither is linked to your name, email, computer name or account. Before this, the server used the computer's name: it no longer does.
- No person profiles are created (`person_profiles: 'never'`, `$process_person_profile: false`), and `identify()` is never called.
- Your IP address is not stored: every event carries `$ip: null`, so PostHog does not fill it in, and `$geoip_disable: true`, so it is not used to find your location. The PostHog project's "Discard client IP data" setting is meant to be on as well.
- Web addresses and IP addresses (also local network ones) are removed from everything sent; the server also removes your home folder (it holds the computer's user name).

### What is never collected

The text of buttons and pages, song lyrics, Bible verses, programs and their items, anything you type, file and folder names, names, emails and passwords, your IP address or your network's addresses.

### How to turn it off

Settings > Privacy > **Share anonymous usage data** (on by default; needs the right to edit settings). From then on no event, error or screen recording is sent, neither by the app windows nor by the server, on every device connected to this app. A window that has heard it is off does not start PostHog at all on its next start; a new device sends nothing until it has asked the server.

### Your Church Hub account

*This part is about signing in (Church Hub Cloud, the web app, the phone app). The usage data above is separate: it is never linked to your account.*

#### What it is

Your account is your email address, checked by whoever signs you in: Google, Apple, or a 6-digit code we email you. One email is one account, whichever way you sign in. We get your email and whether it is verified, never your password, contacts or profile.

#### What we keep, and where

On the Church Hub service's own storage:

- The churches you own or were added to, by your email (your church's admin adds the emails of its users).
- Which sign-in you used (Google, Apple, or a code), and when, inside an encrypted cookie in your browser for up to 30 days (12 hours for a Church Hub admin). No list of sessions is kept on the server: only that your account has signed in, with a counter that signing out moves on (it ends all your sessions), under a scrambled value of your email.
- For an Apple sign-in: your email and the token Apple gave us to end the link when you delete your account, encrypted.
- A sign-in code, scrambled (hashed) and encrypted, with how many times it was tried: it works for 10 minutes, goes once it is used, and one nobody used is deleted the next day.
- To stop abuse of the codes: how many codes each address and each network address asked for that day, only as scrambled values, kept only for that day.

#### Who else is involved

- **Google** or **Apple**, when you sign in with them, under their own privacy policies.
- **Telnyx** sends the email with your sign-in code: it gets your email address and the code.

Nobody else gets your account data, and it is never sold.

#### Deleting your account

Go to **hub.radiocrestin.ro/account** (or Settings > Church Hub Cloud > Delete account in the web app), sign in, and choose **Delete account**. You sign in once more to confirm. Then we sign you out everywhere, remove your email from our records of the churches you were a user or owner of, forget your Apple link (and ask Apple to end it), and keep nothing about you. Your churches keep their data: a church you owned stays, without an owner. A church that still lists your email as one of its users marks it again when it next syncs: that list belongs to the church; ask its admin to remove you. A church computer's cloud backups are deleted on that computer: Settings > Backup > **Delete my backups**.

## Română

Church Hub trimite date anonime de utilizare, ca să vedem cum este folosită aplicația, să găsim problemele și s-o îmbunătățim. Din ele nu se poate afla cine ești sau ce biserică ești.

### Ce colectăm

Aceleași evenimente și detalii ca în tabelele de mai sus (numele lor sunt cele din cod):

- `button_pressed`: a fost apăsat un buton, un link, un element de meniu, o filă sau un comutator.
- `shortcut_used`: a fost apăsată o scurtătură de tastatură (niciodată în timp ce scrii într-un câmp).
- `$pageview` / `$pageleave`: a fost deschisă / părăsită o pagină.
- `app_started`: fereastra aplicației (sau serverul) a pornit.
- `startup_failed`: la pornire, aplicația nu a putut ajunge la server.
- `$exception`, `warning`, `server_message`: erori și probleme, cu mesajul lor (fără adrese).
- `$snapshot`: o bucată din înregistrarea ecranului, cu textele ascunse.

Cu fiecare eveniment se trimit: id-ul aleatoriu al dispozitivului, id-ul aleatoriu al instalării, modelul paginii (de exemplu `/songs/$songId`), versiunea aplicației, sistemul de operare și versiunea lui, motorul browserului, dimensiunea ecranului și a ferestrei.

**Înregistrarea ecranului:** toate textele și toate câmpurile sunt ascunse (în locul cuvintelor apar doar blocuri gri); imaginile și clipurile video sunt lăsate deoparte. Ecranele de proiecție (`/screen/…`) nu sunt înregistrate niciodată.

### De ce

Ca să aflăm ce funcții sunt folosite și care nu, să găsim butoanele apăsate care nu funcționează și să reparăm erorile înainte să ne fie semnalate.

### Unde ajung

La PostHog, în cloudul său din Uniunea Europeană (Frankfurt, Germania). Nimeni altcineva nu le primește și nu sunt vândute niciodată.

### Cât timp sunt păstrate

Cât permite planul PostHog al proiectului: aproximativ un an pentru evenimente și erori, 30 de zile pentru înregistrările ecranului. Apoi sunt șterse.

### Cum rămân anonime

Fiecare dispozitiv primește un id aleatoriu, iar fiecare instalare altul; niciunul nu este legat de numele, e-mailul, numele calculatorului sau contul tău. Nu se creează profiluri de persoane. Adresa ta IP nu este păstrată și nu este folosită ca să afle unde te afli. Adresele web și adresele IP (și cele din rețeaua locală) sunt scoase din tot ce se trimite.

### Ce nu colectăm niciodată

Textul butoanelor și al paginilor, versurile cântărilor, versetele biblice, programele și elementele lor, nimic din ce scrii, nume de fișiere și foldere, nume, adrese de e-mail și parole, adresa ta IP sau adresele din rețeaua ta.

### Cum oprești trimiterea

Setări > Confidențialitate > **Trimite date anonime de utilizare** (pornit implicit; trebuie dreptul de a modifica setările). De atunci nu se mai trimite niciun eveniment, nicio eroare și nicio înregistrare a ecranului, nici din ferestrele aplicației, nici din server, pe toate dispozitivele conectate la această aplicație.

### Contul tău Church Hub

*Partea aceasta e despre conectare (Church Hub Cloud, aplicația web, aplicația de telefon). Datele de utilizare de mai sus sunt separate: nu sunt legate niciodată de contul tău.*

#### Ce este

Contul tău este adresa ta de email, verificată de cel care te conectează: Google, Apple sau un cod de 6 cifre pe care ți-l trimitem pe email. Un email înseamnă un singur cont, oricum te-ai conecta. Primim emailul tău și dacă e verificat, niciodată parola, contactele sau profilul tău.

#### Ce păstrăm și unde

Pe stocarea proprie a serviciului Church Hub:

- Bisericile pe care le deții sau în care ai fost adăugat, după emailul tău (administratorul bisericii adaugă emailurile utilizatorilor ei).
- Cu ce te-ai conectat (Google, Apple sau un cod) și când, într-un cookie criptat din browserul tău, cel mult 30 de zile (12 ore pentru un administrator Church Hub). Pe server nu se păstrează nicio listă de sesiuni: doar faptul că te-ai conectat, cu un contor pe care deconectarea îl mută mai departe (îți încheie toate sesiunile), sub o valoare amestecată a emailului tău.
- Pentru o conectare cu Apple: emailul tău și tokenul primit de la Apple ca să putem încheia legătura când îți ștergi contul, criptate.
- Un cod de conectare, amestecat (hash) și criptat, cu numărul de încercări: merge 10 minute, dispare după ce e folosit, iar unul nefolosit se șterge a doua zi.
- Ca să nu se abuzeze de coduri: câte coduri a cerut în ziua respectivă fiecare adresă de email și fiecare adresă de rețea, doar ca valori amestecate, păstrate doar în ziua aceea.

#### Cine mai e implicat

- **Google** sau **Apple**, când te conectezi cu ei, după propriile lor politici de confidențialitate.
- **Telnyx** trimite emailul cu codul tău de conectare: primește adresa ta de email și codul.

Nimeni altcineva nu primește datele contului tău și nu le vindem niciodată.

#### Ștergerea contului

Intră pe **hub.radiocrestin.ro/account** (sau, în aplicația web, Setări > Church Hub Cloud > Șterge contul), conectează-te și alege **Șterge contul**. Te mai conectezi o dată ca să confirmi. Apoi te deconectăm peste tot, îți scoatem emailul din evidența noastră a bisericilor în care erai utilizator sau proprietar, uităm legătura cu Apple (și îi cerem lui Apple s-o încheie) și nu mai păstrăm nimic despre tine. Bisericile își păstrează datele: o biserică pe care o dețineai rămâne, fără proprietar. O biserică ce are încă emailul tău printre utilizatori îl marchează din nou la următoarea sincronizare: lista aceea e a bisericii; roagă-l pe administratorul ei să te scoată. Copiile de rezervă din cloud ale unui calculator al bisericii se șterg de pe acel calculator: Setări > Copie de rezervă > **Șterge-mi copiile**.
