# Release notes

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
