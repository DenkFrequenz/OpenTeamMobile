# Changelog

## 1.0.9

* Show configured service accounts alongside manual credentials in the shared vault, including accounts created by existing and future agents.
* Open the existing account configuration directly from the vault and search by service, name, alias or account identity.
* Preserve empty password fields and indicate existing saved passwords without fetching their values.
* Refresh accounts while open and after returning to the app, retain disconnected accounts, and report loading failures instead of showing an empty vault.
* Preserve the application ID, signing certificate and existing data. No server restart is required.

## 1.0.8

* Correct the server database allowlists so the Tavily provider already offered in the app can be saved for search and page fetch.

* Read text messages aloud with installed Android voices.
* Pause and resume at the same playback position, stop playback, or switch to another message.
* Preview voices and save the preferred voice and speaking speed.
* Prefer a matching offline voice with high quality for automatic selection.
* Pause on app switching or audio focus loss and stop when leaving a chat or starting a recording.
* Read long messages in consecutive sections while preserving paragraphs and removing Markdown formatting.
* Keep synthesis files in the private app cache and remove them after playback or cancellation. No server update is required.

## 1.0.7

* Add a personal note after a chat or agent name, such as `Hannah (Email)`.
* Hold a chat in the list or open its menu to add, change or remove the note.
* Show notes in chats, the team list and recent conversations.
* Store notes locally using Android Keystore, separately for each server account. Notes work offline and are never included in messages, agent profiles or server requests.
* Preserve notes across app restarts. This update requires no server changes.

## 1.0.6

* Keep voice recordings when switching apps or leaving a chat.
* Recover audio and queued messages after reopening the app.
* Persist the send request before transcription and retry interrupted uploads in the original chat.
* Keep the same delivery identifier across retries, including a lost server acknowledgement.
* Remove saved audio only after confirmed delivery or explicit discard.
* No server changes are required for this update.


## 1.0.5

- Save entered account settings before connecting, including non-OAuth accounts. A failed save stops the connection attempt.
- Include the OpenTeam 0.0.21 server extension for modern account fields, updating existing accounts, and authorized software installation or alternative service access. Shared instructions apply to all existing and future agents, workers and background runs, without repeating task approvals.

* Display ordinary line breaks in chat messages after sending, receiving and reopening a conversation.
* Preserve existing Markdown paragraphs, lists, hard breaks and code blocks.
* The line break fix requires no message migration. Applying the optional server extension requires reloading the server, worker and computer services.


## 1.0.4

* Fix agent files appearing as plain filenames without a downloadable attachment. Both single file messages and arrays of uploaded files are supported.
* Keep captions, suppress redundant filename text and deduplicate attachment cards.
* Validate file references and prevent repeated open actions while a file is loading.
* Preserve the OpenTeam 0.0.21, API protocol 2 compatibility baseline.


## 1.0.3

* Update the client core, contracts and server extensions to OpenTeam 0.0.21, API protocol 2.
* Display completed questions compactly with the question, selected answer and status aligned.
* Support incremental chat responses while isolating caches between accounts and handling older full responses.
* Load small image previews in conversations and fetch the original when opened or downloaded.
* Show verified account identity, connection method and configured target. Check supported accounts and show when another sign in is required.
* Support Home Assistant, X and the updated T3 Code connection information through the server marketplace. Each service still requires its own setup.
* Offer transcription languages for the selected provider and model, while retaining manual language codes.
* Preserve shared vaults, TOTP, custom services, fallback models and reply language. Use the upstream final reply delivery fix without applying the older duplicate patch.

Compatibility baseline: OpenTeam 0.0.21, API protocol 2 and the included server extensions. See [validation](VALIDATION.md) for the actual test scope.

## 1.0.2

### Fixed

* Chat previews now display bold, italic and other inline formatting without showing Markdown markers.
* Question cards no longer repeat the same question above the choices.
* Completed questions show readable answer labels instead of internal option values.

### Improved

* Question cards use consistent spacing and aligned choices. Select an answer, then confirm with Send answer. Multiple selections remain supported.
* Choose Custom answer to open a labeled text field. A failed submission keeps your answer available for retry.
* Message and recording controls use a centered upward arrow in a round send button with even padding inside the composer.
* The repository home page now links directly to this changelog and highlights changes in the latest release.

Compatibility baseline: OpenTeam 0.0.20, API protocol 2 and the included server extensions. See the [validation report](VALIDATION.md) for completed checks and the earlier live OpenAI test baseline.

## 1.0.1

* Record directly inside the message composer with a live waveform.
* Pause, resume, discard or send a recording without opening a separate panel.
* Send the transcription directly as a message. Keep the recording available for retry if transcription fails.
* Stop a delayed transcription from sending after leaving its chat.
* Remove Android notifications when their chat is read. Keep other unread notifications and ignore stale read receipts.
* Keep the independent setup assistant and the requirement to connect your own server. No account, private server connection or provider credentials are included.

Compatibility baseline: OpenTeam 0.0.20, API protocol 2 and the included server extensions. The new checks use a synthetic protocol fixture and an Android API 35 emulator. See the [validation report](VALIDATION.md) for the distinction from earlier live OpenAI tests.

## 1.0 Build 1

First release of Open Team Mobile by DenkFrequenz.

Tested with OpenTeam 0.0.20, API protocol 2 and the included server extensions.

* Guided setup for a server chosen by the user.
* English and German interface with six visual themes.
* Agent chats, group conversations, tasks and routines.
* Voice messages, attachments and the remote computer view.
* Existing model and provider settings loaded from the connected server.
* Optional server extensions for shared credentials, custom services and fallback models.
* Encrypted local storage on Android.
* No bundled account, personal server connection or provider credentials.
* In app help connected to this repository.
* Direct links to repository Issues from setup and app information.
* Navigation labels remain readable on narrow displays with large text.
* Automated web and Android checks.

See the [validation report](VALIDATION.md) for completed tests and remaining limitations.
