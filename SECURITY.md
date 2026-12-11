# Privacy and security

## Data storage and connections

The Android app encrypts sessions, message drafts and the local chat cache through Android Keystore. Model and service credentials entered in the app are sent to the server selected by the user. No account, personal server connection or provider key is bundled with the app.

The browser development mode uses sessionStorage instead of Android Keystore. It is a development environment, not the Android storage implementation.

The app contains no advertising or analytics SDK and does not send telemetry to DenkFrequenz. The selected server and any providers configured on it process requests under their own policies.

## Personal notes

Personal notes beside chat names are local display preferences. Android stores them in encrypted app storage, separately for each server address and account. They are excluded from Android backups and are never sent to the server, added to an agent profile or included in a message. Signing back into the same account on the same installation restores its notes. Uninstalling the app or clearing its data removes them. Notes are not synchronized to other devices.

## Shared server features

Server administrators control their own installation and data. The server extensions provide a shared vault and shared model configuration for the team. They do not isolate unrelated tenants.

Back up the vault encryption key together with the encrypted vault and protect both. Access granted to agents applies to the selected shared values.

## Reporting a vulnerability

Do not post exploit details, credentials, private server addresses, conversations or unredacted logs in an issue.

If the repository's Security tab offers private vulnerability reporting, use that option. Otherwise, contact the maintainer through an existing private channel or open an issue requesting a private contact method without including the sensitive details.

Include the affected version, a minimal reproduction using synthetic data and the expected impact in the private report.

## Release handling

Signing keys, test accounts and real API credentials remain outside the repository. The source check detects common secret formats and prohibited files, but it does not replace review of source, release assets and history before publication.

## Voice recovery

Android stores microphone recordings in its private app directory, excluded from backups and outside the temporary cache. The recording file is finalized when the app moves to the background. Audio remains available until the server confirms the resulting message or the user explicitly discards it. A queued send resumes after the app reconnects or reopens, using the original chat and delivery identifier. Removing app data or uninstalling the app also removes these recordings. The browser development build keeps audio checkpoints in IndexedDB.
