# Build Open Team Mobile

## Requirements

Use Node.js 22.12 or later, npm, Git, Java 21, Android SDK platform 36 and Android Build Tools 36.0.0. Set `JAVA_HOME` and `ANDROID_HOME` for your installation. The Gradle wrapper is included.

## Local checks and development

```bash
npm ci
npm run check:public
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests start a local protocol fixture with synthetic data. They do not need an OpenAI key. Set `OPENTEAM_TEST_PREVIEW=1` to test the production build after building it.

For the server helpers, run:

```bash
python3 -m unittest discover -s server-extension -p 'test_*.py'
python3 -m unittest discover -s server-extension/native -p test_computer_lifecycle.py
```

## Android build

```bash
npm run android:sync
cd android
./gradlew --no-daemon :app:testDebugUnitTest :app:lintRelease :app:assembleRelease
```

Use `gradlew.bat` on Windows. Without signing variables, the output is `android/app/build/outputs/apk/release/app-release-unsigned.apk`. Use `:app:assembleDebug` for a local development build.

The application ID is `de.openteam.mobile.publicapp`. The current release and package version are 1.0.4, with Android version code 10. The public version series starts at 1.0.0. Android version codes increase independently to support updates between test installations. They do not determine the public build number.

## Signing a release

Keep the signing key outside the repository. Gradle reads these variables at build time; they are not embedded into the web application:

* `OPENTEAM_PUBLIC_KEYSTORE`: absolute path to your keystore.
* `OPENTEAM_PUBLIC_STORE_PASSWORD`: keystore password.
* `OPENTEAM_PUBLIC_KEY_ALIAS`: alias, with `openteam-public` as the default.
* `OPENTEAM_PUBLIC_KEY_PASSWORD`: key password, if it differs from the store password.

With these variables set, `:app:assembleRelease` produces `app-release.apk`. Keep the same application ID and signing key for future updates and increase `versionCode` in the Android build configuration.

A build signed with your own key cannot update an installed build signed by another maintainer. Use a separate application ID if you need both installations.

## Source archive

Review and commit the source, then package it from a clean working tree:

```bash
npm run check:public
npm run package:source
```

The archive is created from the current Git commit and has an adjacent SHA256 checksum. It excludes Git history, local build outputs and ignored configuration. Do not upload a complete development folder in place of this archive.

## Release verification

Confirm the app label, version, application ID and signing certificate. Compare the web assets inside the APK with the tested production build. Scan the source and unpacked APK for credentials before upload.

The [validation report](../VALIDATION.md) distinguishes local tests from checks against an actual server. Real model tests require a dedicated server and credentials supplied by its operator.
