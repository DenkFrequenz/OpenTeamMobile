# Validation

## Release 1.0.9: saved accounts in the shared vault

Public version **1.0.9**, Android version code **15**, preserves the public application ID and signing certificate. Existing server account storage is reused; no server changes or migration are required. The overview reads only the existing redacted account metadata.

All 83 unit checks, TypeScript, production build, Android unit checks, release lint and signed APK validation passed. Five browser scenarios cover the saved mailbox, search, opening account settings, preserving an omitted password, automatic refresh, disconnected states, loading errors, manual logins and payment cards. Layout checks cover all six designs, light and dark themes, large text, narrow screens and landscape.

The public source and APK are scanned for private configuration. Packaged web assets are compared with the built files. Native speech code is unchanged from 1.0.8 and was not retested for this UI change. The physical handset was not tested. See the preceding release section for the native speech checks.

## Release 1.0.8: message reading and Tavily configuration

Public version **1.0.8**, Android version code **14**, retains its existing application ID and signing certificate. The private edition has a separate version series.

All 79 public unit checks, TypeScript, the production build, Android unit checks, release lint and the signed APK build passed. Three browser scenarios cover message switching, pause, resume, stop, leaving the chat, saved voice and speed preferences, and the spoken preview. Layout checks cover all six designs, light and dark themes, large text, narrow screens and landscape. Browser speech is mocked for deterministic interface checks.

The signed Android APK was also tested with the installed Google speech engine and a downloaded German voice in an isolated emulator. Actual synthesis produced a nonempty audio file. Playback position remained fixed while paused, advanced after resuming, paused on backgrounding, and remained stopped after cancellation during synthesis. An initial run correctly reported that the emulator had no German voice installed; the final run passed after installing the voice pack. The user's physical handset and every third party voice engine have not been tested. Voice quality depends on the selected installed voice; the app provides a preview and selection.

The server extension now includes Tavily in all three database provider constraints, matching the existing client and server catalogs. Five schema tests passed. A live transactional validation accepted all 12 supported tool and provider combinations and rejected four invalid rows. The migration preserved stored provider settings and required no service restart. Tests used a synthetic key and rolled back provider writes; they do not constitute a Tavily account authentication check.

The reading feature needs no server update. Existing installations affected by the Tavily save error need the [database constraint correction](server-extension/README.md#database-provider-constraints).

## Release 1.0.7: personal notes

Public version **1.0.7**, Android version code **13**, keeps the existing application ID and signing identity. Personal notes are local display preferences, separate from agent names, messages and server data. No server update is required.

All 75 unit checks, TypeScript, the production build, Android unit checks, release lint and the signed APK build passed. Six browser scenarios verify creating, changing and removing notes, storage after reload, offline edits, a failed local write, account isolation, and the absence of note text from outgoing requests. They cover all six designs in light and dark themes, large text, narrow screens and the landscape editor.

Two Android checks use the signed release APK with an isolated service fixture. They save through the actual interface, verify encrypted storage, recreate the Activity and recover the same note after a forced process restart. An initial emulator run hit an instrumentation focus timeout; repeating the restart scenario with the same APK passed. These checks do not represent testing on every physical handset.

## Release 1.0.6: voice recovery

Public version **1.0.6**, Android version code **12**, retains the existing application ID and signing certificate. Recordings survive an app switch and remain recoverable in the original chat. Sending enters the durable outbox before transcription, retaining the audio until server confirmation or explicit discard. A stable delivery identifier prevents duplicate messages after retries. This update requires no server changes.

The verification scenarios cover app switching, leaving and reopening a chat, a failed transcription followed by recovery, a lost delivery acknowledgement, pause and resume, discard, the duration limit and compact controls. Native checks use the signed APK with real MediaRecorder output and compare audio bytes after Activity recreation and a forced process restart. These checks use an emulator and isolated service fixtures; they do not represent a test on every physical handset.


## Release 1.0.5: chat lines and account setup

Public version **1.0.5**, Android version code **11**, preserves the existing application ID and signing certificate. The compatibility baseline is OpenTeam 0.0.21, API protocol 2.

Chat text preserves ordinary line breaks and blank paragraphs after sending and reopening. The connection screen saves current account fields before connecting, including accounts without OAuth, and stops if saving fails. Stored secrets that were not changed remain stored.

All 75 public unit checks, TypeScript, the production build, Android unit checks, release lint and the signed APK build passed. Three production browser cases verify sending and reopening multiline messages, saving account fields before connection, and stopping after a failed save. These use an isolated server fixture. The 13 packaged web assets match the tested build, and the public source and APK scans found no private configuration.

The included [account setup extension](server-extension/account-setup/README.md) exposes current connector setup fields and permits supplying already-authorized credentials to an existing account. It also removes connector-only restrictions on authorized browser, API and installed CLI alternatives. Installation of ordinary tools needed for a requested task is explicitly supported using existing administrative access. It does not grant operating-system privileges or bypass provider authentication requirements.

The server patch passed 50 targeted tests, server and computer type checks, and server, worker and computer production builds. One existing email account was connected and verified on the live service using the supported configuration interface; no email was sent. This is not a claim that every provider or software installation has been tested. The shared instructions cover existing and newly created agents, workers and background runs, with managed skills enabled or disabled. The tests exercise the actual prompt assembly for different main agents, executors, knowledge workers and graphical computer workers. They also check native host context and explicit read-only assignments. Plugin execution is checked across all ten task origins for existing and new agents, including replay protection; the former direct-user-turn-only installation gate is removed. The extension requires a service reload; the mobile text rendering fix does not.

Download [Open Team Mobile 1.0.5](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.5). Its checksum file identifies the signed APK and matching public source archive.

## Release 1.0.4: agent file attachments

Public version **1.0.4**, Android version code **10**, keeps the existing application ID and signing certificate. The compatibility baseline remains OpenTeam 0.0.21, API protocol 2.

Agent `SendMessage` persists a single file in `metadata.attachment`; client uploads use `metadata.attachments`. The app previously recognized only the array. Both forms now render file cards, including messages loaded from history. Captions are retained, redundant filename text is suppressed and duplicate references produce one card. Invalid references do not become download links.

All 71 public unit tests passed. The two new production browser cases verify history and live delivery, captions, deduplication, authenticated CSV download with exact byte comparison and visible download errors. Three existing integration cases passed, including original image downloads and thumbnails. TypeScript, the production build, Android unit checks, release lint and the signed APK build passed.

The new Android API 35 instrumentation case ran against the signed release APK. It exercised the actual native bridge and Android document picker, then compared the saved CSV checksum with the input. This complements the browser test of the full chat attachment flow. No replacement was made to the production bridge. The live server also returned an affected CSV with a checksum matching its asset ID.

The native host context source correction below is retained. Its activation is a separate operator action and is not required for this client file fix. The historical sections below describe validation of earlier releases rather than additional tests repeated for 1.0.4.

Download [Open Team Mobile 1.0.4](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.4). Its checksum file identifies the signed APK and matching source ZIP.

## Native host context correction, December 11, 2026

This source update corrects the server instructions for native installations. The current Android release remains 1.0.3. Main agents and delegated workers receive the same configured host facts and existing administrative authorization. The container description remains unchanged unless native mode is explicitly enabled. Read only assignments retain their operation limits while allowing an authorized account switch for inspection.

The 17 targeted messaging tests passed, including main and worker prompt assembly. Messaging, server and worker TypeScript checks and both production bundles passed. The extension installer passed validation and application to a clean copy of the pinned upstream commit; its three messaging files matched the built sources byte for byte. All 67 public source unit tests and the public source scan passed.

This correction changes neither the client API nor Android code. It does not grant Unix privileges and does not guarantee every future model decision. Operators must configure their actual deployment as described in [Native host access](server-extension/native/HOST-ACCESS.md).

## Historical release 1.0.3 identity

Release **Open Team Mobile 1.0.3** used Android version code **9**, application ID `de.openteam.mobile.publicapp`. It uses the same signing certificate as the preceding public releases. The setup assistant starts without a configured server, account or provider key.

## OpenTeam 0.0.21 integration

The tested baseline is **OpenTeam 0.0.21 with API protocol 2**, commit `3318520cfe6559d9f50a25ba9841115cd6f26648`, with the included server extensions.

* The server, computer runtime and worker passed TypeScript checks and production builds.
* All 52 targeted runtime tests passed, including final reply delivery after progress messages, fallback model routing and web provider adapters.
* All 8 Python service helper tests and 10 native maintenance unit tests passed.
* The public extension installer passed its clean source check and applied to the pinned upstream revision.
* A database copy was migrated before the live update. The migration adds the optional plugin account identity field. Counts of accounts, sessions, agents, chats, messages, routines and runs were preserved.
* After the native server update, its health endpoint reported ready for the API, database, queue, computer and inference, with transcription configured.
* Authenticated HTTPS checks covered full and incremental bootstrap responses, chat history, the 23 entry plugin catalog including Home Assistant and X, transcription language discovery, the shared vault and model settings. An unauthenticated bootstrap request was rejected.
* A temporary image verified the real native image codec, preview route and original download. The 1,770,843 byte original produced a 34,100 byte preview. The temporary asset was removed afterward.

## App checks

* All **63 unit tests** passed, including incremental response reconstruction, recovery from an invalid delta and cache isolation between accounts.
* All **65 production browser cases** passed. These cover setup, chats, questions, recording, six themes, small screens and large text.
* New browser cases verify compact completed questions in dark and light themes, standard and narrow displays, large text and landscape. They also cover model specific transcription languages, retaining a custom language, account checks and expired authorization, new marketplace entries, and fetching a thumbnail before the original image.
* TypeScript checks, the production web build, Android unit tests, release lint and the signed APK build passed.
* All **13 packaged web assets** match the tested production build byte for byte.
* The public source and unpacked APK passed checks for credential patterns and known personal configuration. No private connection or activation data was found.

## Scope and limits

The browser cases use a local server fixture. The separate live HTTPS checks use the updated native server. This release does not claim that every external provider or every Android device was tested. Home Assistant, X and other integrations still require the operator's own accounts and configuration. Their live external authorization flows were not exercised in this release.

The existing native recording and notification code was not changed. Its Android API 35 instrumentation baseline remains the three tests documented for release 1.0.1. The earlier real OpenAI conversation, model probe and Activity recreation tests used OpenTeam 0.0.20; no new model conversation was charged for this update.

A complete fresh deployment of every Docker image on an unrelated server is outside this baseline. Native maintenance requires its own compatible host setup. Vite still reports the size of the main JavaScript bundle; Android lint reports no errors.

## Historical release 1.0.3 artifacts

Download [Open Team Mobile 1.0.3](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.3). The adjacent checksum file identifies the APK and matching public source archive.

APK SHA256: `3e1622b30e92454baaedffcbaeb2b45b81a3d5315f89f55bf2b72555fafb7754`

Signing certificate SHA256: `c790e01531d25ee08588f026d531bf39ba558f99556c4e683fdebe0533610ed9`

GitHub checks are available on the [Actions page](https://github.com/DenkFrequenz/OpenTeamMobile/actions).

## Mail delivery extension, 11 December 2026

This server update keeps Android version 1.0.6 unchanged. It adds conversational approval of a saved draft, explicit standing permissions, HTML bodies and embedded images. Default review stays enabled for existing and new agents. A request to see a draft overrides a standing permission for that message.

Validation on OpenTeam 0.0.21 with API protocol 2:

* 93 tests passed across 10 contract, messaging, connector and server integration test files. No tests failed.
* The server integration tests used a separate database. SMTP delivery used an in memory transport. No email was sent to a real recipient.
* Covered approval of an existing draft, repeated approval, cancellation, agent ownership, single message permission, explicit previews and saved preference changes in both directions.
* Covered MIME HTML and Content IDs, frozen attachment bytes and removal of stale HTML after a plain text edit.
* Server and computer type checks passed. Server, worker and computer builds passed.
* The 26 file installer passed baseline checks, exact output hashes, repeated application and protection of unrelated local changes.
* The complete extension sequence was applied to a clean checkout of the pinned upstream commit. All 39 final source files from the account setup and mail updates matched their manifests.
* After activation, all runtime services and authenticated API checks passed. Existing account configuration and review preferences were preserved. Compiled instructions, cached skills and all worker types include the updated approval rules.

The tests verify protocol and application behavior. They do not guarantee that a language model interprets every ambiguous instruction correctly. This update did not repeat Android device testing because it changes only the server.
