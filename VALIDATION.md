# Validation

## Release identity

The current release is **Open Team Mobile 1.0.2**. The package version and Android version name are 1.0.2, with Android version code 8. The application ID is `de.openteam.mobile.publicapp`.

The APK uses the same signing identity as the first public release. The setup assistant starts without a configured server, account or provider key. Support links open this repository's Issues.

## Current release checks

* All 60 unit tests passed, including formatted previews, literal punctuation and removal of interactive links and remote images from previews.
* TypeScript checks and the Vite production build passed.
* All 60 production browser cases passed, including setup, chats, questions, recording, six themes, narrow screens and large text.
* Six new browser cases cover formatted chat previews, selection followed by explicit confirmation, duplicate question removal, custom answers, retry after a failed submission, multiple selections, skipping and question layout in dark and light themes.
* Recording layout checks verify a circular send button, a centered icon and equal insets in the composer at standard phone width, 320 pixels with large text and landscape dimensions.
* Visual inspection checked question spacing and recording controls in dark and light themes. The existing recording cases also passed for pause and resume, direct sending, discard, retry after a transcription error, leaving a chat during transcription and the recording limit.
* Android unit tests, release lint and the signed release build passed.
* The APK signature was verified. Its 13 web assets match the tested production build byte for byte.
* Source files and every unpacked APK file were checked for credential patterns and known personal activation data and server references. No matches were found.

The current browser checks use a local protocol fixture with synthetic data. They do not call a model provider. The new version has not been validated on every physical device.

## Recording and notification baseline

Version 1.0.1 passed three instrumentation tests on an Android API 35 emulator using its signed release APK. They exercised actual audio encoding with pause and resume, removal of read notifications through the real background receiver, preservation of other unread chats, suppression in the visible chat and monotonic read markers. Native recording and notification code is unchanged in 1.0.2; those instrumentation tests were not repeated for this interface update.

## Earlier functional baseline

The integration test server for the first release reported **OpenTeam 0.0.20**, API protocol **2**, on the stable channel. Its upstream source is pinned to commit `3c7cb2297e6175a49c2aa725030422b1d316f7d9` and includes the supplied server extensions. The real provider tests used **OpenAI GPT 5.4**.

Three native acceptance tests ran against that separate server with a real OpenAI provider. They covered the setup assistant, an actual model probe, saving the existing model configuration, a new agent conversation with a fresh provider reply, and draft persistence after Android Activity recreation. Fallback models were disabled for that conversation test. Those live provider tests were not repeated for 1.0.1 or 1.0.2.

The first release also passed 8 server helper tests, 10 optional computer maintenance tests and help overlay spacing checks in 96 combinations. The server extensions are unchanged in 1.0.2.

## Automation and limits

The repository includes GitHub Actions for web, server helper and Android checks. Completed runs are recorded on the [Actions page](https://github.com/DenkFrequenz/OpenTeamMobile/actions). See the [automation guide](automation/README.md).

A complete fresh deployment of every Docker image on an unrelated Linux server is outside the integration baseline. Native computer maintenance requires its own compatible host setup.

Vite reports the size of the main JavaScript bundle. Android lint reports no errors and six warnings concerning available dependency updates, orientation locking and unused Capacitor resources.

## Release artifact

Download `OpenTeamMobile1.0.2.apk` from the [release page](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.2). The adjacent checksum file identifies the exact APK and source archive.

APK SHA256:

```text
fcebe91eaf6e48665d5ca687347a616db354255a7f1a2a036a827816343db7f5
```

Signing certificate SHA256:

```text
c790e01531d25ee08588f026d531bf39ba558f99556c4e683fdebe0533610ed9
```
