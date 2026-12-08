# Validation

## Release identity

The app is **Open Team Mobile 1.0**. Its package version is 1.0.0, Android version name is 1.0 and Android version code is 5. The application ID is `de.openteam.mobile.publicapp`.

The repository preparation changes the help destination to this repository and corrects the version shown on the startup recovery screen. Build 5 also keeps navigation labels within the screen when large text is selected on a narrow display. It does not change model request handling.

## Current release checks

* 57 unit tests passed.
* TypeScript checks and the Vite production build passed.
* All 47 production browser tests passed under Linux, including setup, chats, tasks, settings, six themes, narrow screens and large text. Navigation labels are checked for clipping.
* All 8 server helper tests and 10 optional computer maintenance tests passed.
* The production startup recovery test passed after the version correction.
* Android unit tests, release lint, the signed release build and the separate instrumentation build passed.
* The APK signature was verified. Its 13 web assets match the tested production build.
* Source files and the unpacked APK were checked for known personal credentials and server references. No matches were found.
* The published source is prepared from an independently reviewed tree. Signing keys, test accounts, raw logs and private configuration are excluded.

The browser checks use a local protocol fixture with synthetic data. They do not call a model provider.

## Earlier functional baseline

Three native acceptance tests ran against a separate OpenTeam server with a real OpenAI provider. They covered the setup assistant, an actual model probe, saving the existing model configuration, a new agent conversation with a fresh provider reply, and draft persistence after Android Activity recreation. Fallback models were disabled for that conversation test.

Those native provider tests used an Android emulator. They were not repeated for the navigation, repository links and startup version changes in this build. The current release has not been tested on every physical device.

The help overlay spacing was also checked in 96 combinations across themes, text sizes and orientation. The measured minimum content gap was 20 CSS pixels, with no horizontal overflow or underlying layout movement.

## Server and automation limits

The extension script was checked against a clean copy of the pinned upstream commit. The resulting server, worker and computer builds passed. The combined Docker Compose configuration was validated with synthetic values.

A complete fresh deployment of every Docker image on an unrelated Linux server is outside that baseline. Native computer maintenance requires its own compatible host setup.

The repository includes GitHub Actions for web, server helper and Android checks. This report describes the local release validation; completed automation runs are recorded on the [Actions page](https://github.com/DenkFrequenz/OpenTeamMobile/actions). See the [automation guide](automation/README.md).

## Build notices

Vite reports the size of the main JavaScript bundle. Android lint reports an orientation restriction and three unused Capacitor resources. These notices do not prevent the release build.

## Release artifact

Download `OpenTeamMobile1.0.apk` from the [release page](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0-build5). The adjacent checksum file identifies the exact APK and source archive.

APK SHA256:

```text
a2402a366a9ad6a62373c1ea10d83c9d856e91e1742257156f90eb1951410d96
```

Signing certificate SHA256:

```text
c790e01531d25ee08588f026d531bf39ba558f99556c4e683fdebe0533610ed9
```
