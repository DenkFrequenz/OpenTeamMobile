# Validation

## Release identity

The current release is **Open Team Mobile 1.0.1**. The package version and Android version name are 1.0.1, with Android version code 7. The application ID is `de.openteam.mobile.publicapp`.

The APK uses the same signing identity as the first public release. The setup assistant starts without a configured server, account or provider key. Support links open this repository's Issues.

## Current release checks

* All 57 unit tests passed.
* TypeScript checks and the Vite production build passed.
* All 54 production browser cases passed, including setup, chats, recording, six themes, narrow screens and large text. One setup layout case timed out while creating its browser page during concurrent build activity; its separate rerun passed. No application assertion failed in that attempt.
* The seven new recording cases cover pause and resume, direct sending, discard, retry after a transcription error, leaving a chat during transcription, the recording limit, and layout in dark and light themes.
* Visual inspection confirmed the recording controls at standard phone width in the dark theme and at 320 pixels with large text in the light theme. Automated layout checks also cover landscape.
* Android unit tests, release lint, the signed release build and the separate instrumentation build passed.
* Three instrumentation tests passed on an Android API 35 emulator using the signed release APK. They exercised actual audio encoding with pause and resume, removal of read notifications through the real background receiver, preservation of other unread chats, suppression in the visible chat and monotonic read markers.
* The APK signature was verified. Its 13 web assets match the tested production build byte for byte.
* Source files and every unpacked APK file were checked for credential patterns and known personal activation data and server references. No matches were found.

The browser and new native checks use a local protocol fixture with synthetic data. They do not call a model provider. The new version has not yet been validated on every physical device.

## Earlier functional baseline

The integration test server for the first release reported **OpenTeam 0.0.20**, API protocol **2**, on the stable channel. Its upstream source is pinned to commit `3c7cb2297e6175a49c2aa725030422b1d316f7d9` and includes the supplied server extensions. The real provider tests used **OpenAI GPT 5.4**.

Three native acceptance tests ran against that separate server with a real OpenAI provider. They covered the setup assistant, an actual model probe, saving the existing model configuration, a new agent conversation with a fresh provider reply, and draft persistence after Android Activity recreation. Fallback models were disabled for that conversation test. Those live provider tests were not repeated for 1.0.1.

The first release also passed 8 server helper tests, 10 optional computer maintenance tests and help overlay spacing checks in 96 combinations. The server extensions are unchanged in 1.0.1.

## Automation and limits

The repository includes GitHub Actions for web, server helper and Android checks. Completed runs are recorded on the [Actions page](https://github.com/DenkFrequenz/OpenTeamMobile/actions). See the [automation guide](automation/README.md).

A complete fresh deployment of every Docker image on an unrelated Linux server is outside the integration baseline. Native computer maintenance requires its own compatible host setup.

Vite reports the size of the main JavaScript bundle. Android lint reports no errors and six warnings concerning available dependency updates, orientation locking and unused Capacitor resources.

## Release artifact

Download `OpenTeamMobile1.0.1.apk` from the [release page](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.1). The adjacent checksum file identifies the exact APK and source archive.

APK SHA256:

```text
db9dd850061ee0564eb87885fd195aab942115966fa16ee72f4207f1f63c1c51
```

Signing certificate SHA256:

```text
c790e01531d25ee08588f026d531bf39ba558f99556c4e683fdebe0533610ed9
```
