# Automated checks

The [GitHub Actions workflow](../.github/workflows/Checks.yml) runs on pushes, pull requests and manual dispatch.

Both jobs use Ubuntu 24.04 to keep the environment compatible with the locked tools. Android setup installs platform tools explicitly, followed by SDK 36 and build tools 36.0.0.

## Web and server checks

The web job installs the locked dependencies, scans source files, runs unit tests and server helper tests, builds the production app and tests it in Chromium.

Browser tests use synthetic fixtures. They do not use a real provider account.

## Android checks

The Android job uses Java 21 and Android SDK 36. It builds the web assets, syncs the Android project, runs Android unit tests and release lint, then builds an unsigned release APK.

## Access and publishing

Workflow permissions are limited to reading repository contents. No provider keys or signing credentials are supplied. The workflow does not publish releases or deploy a server.

See the [Actions page](https://github.com/DenkFrequenz/OpenTeamMobile/actions) for completed runs. Local equivalents are in the [build guide](../docs/BUILD.md).

Keep real model acceptance tests separate from untrusted pull request code.
