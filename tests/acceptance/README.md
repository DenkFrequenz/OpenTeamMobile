# Acceptance tests against a real server

## Personal note storage in the release app

`PersonalRemarkAcceptanceTest` uses the isolated `tests/fixture-server.mjs` service and a disposable Android emulator. It does not need a real server account. Start the fixture, run `adb reverse tcp:19889 tcp:19889`, and install the signed release app plus the matching instrumentation APK with `OPENTEAM_ANDROID_TEST_BUILD=release`. Run `saveNoteThroughTheReleaseUi`, force stop the app, then run `recoverNoteAfterProcessRestart`. The first test saves through the real interface, checks encrypted storage and recreates the Activity. The second verifies the note after process death. Both methods belong to `de.openteam.mobile.PersonalRemarkAcceptanceTest`. The fixture session is restored to the prior test session afterward.

The browser cases in `tests/e2e/personal-remarks.spec.ts` additionally cover request isolation, separate accounts, offline changes, storage errors, removal, large text and all six designs in light and dark themes.

## Server integration suite

The Android tests use the installed signed release app and actual server responses. They create agents, groups, routines, a skill and an MCP connection. Use a dedicated test server and a separate account.

The reference setup uses OpenTeam 0.0.21 with the included server extensions, OpenAI for inference and transcription, and Android API 36. No credentials, private certificates or signing keys are included. The app connects through its normal sign in form.

## Preparation

1. Start a dedicated OpenTeam server on `127.0.0.1:8787`, apply the [extensions](../../server-extension/README.md), create a test account and configure your own provider access. Select an available model with tool support. Voice tests also need a transcription service.
2. Place `calculator-mcp.py` on the agent computer at `/workspace/android-acceptance-mcp.py`. The agent user must be able to read it and write `/workspace/android-mcp-calls.jsonl`. That log records actual tool calls.
3. For `transport-proxy.mjs`, prepare an adjacent `acceptance-tls` directory with `server.key` and `server.crt`. The test device must trust the certificate chain and the hostname must match. Do not disable certificate validation in the app.
4. Start the proxy with Node. For the emulator, configure `adb reverse tcp:18787 tcp:18787` and `adb reverse tcp:19890 tcp:19890`. Resolve the test hostname to the proxy address from the emulator.
5. Build and install the release app and its instrumentation APK. Set `OPENTEAM_ANDROID_TEST_BUILD=release` when building the instrumentation. See the [build guide](../../docs/BUILD.md) for signing variables.
6. Create a private, untracked `acceptance-input.json` and copy it to `/sdcard/Android/data/de.openteam.mobile.publicapp/files/acceptance-input.json`:

```json
{
  "dedicatedTestServer": true,
  "serverUrl": "https://test.example.com:18787",
  "username": "your test account",
  "password": "your test password"
}
```

## Run the tests

The three cases in `ModelOpenAiAcceptanceTest` cover setup, model management with a real OpenAI call and a new conversation with a draft retained after Activity recreation:

```bash
adb shell am instrument -w -r -e timeout_msec 300000 \
  -e class de.openteam.mobile.ModelOpenAiAcceptanceTest \
  de.openteam.mobile.publicapp.test/androidx.test.runner.AndroidJUnitRunner
```

Additional acceptance suites:

```bash
adb shell am instrument -w -r -e timeout_msec 300000 \
  -e class de.openteam.mobile.RealServerAcceptanceTest \
  de.openteam.mobile.publicapp.test/androidx.test.runner.AndroidJUnitRunner

adb shell am instrument -w -r -e timeout_msec 300000 \
  -e class de.openteam.mobile.VaultInstrumentedTest,de.openteam.mobile.NativePdfAcceptanceTest,de.openteam.mobile.NativeCapabilitiesAcceptanceTest \
  de.openteam.mobile.publicapp.test/androidx.test.runner.AndroidJUnitRunner
```

The 13 server cases include real model replies, routine execution, an MCP calculation, PDF and image understanding, and opening an actual Android notification. PDF and image fixtures contain a random identifier absent from the message text; the reply must recover it from the attachment.

The five additional native cases cover encrypted storage, tamper detection, PDF output, file saving, microphone access and TLS errors. One test occupies all four HTTP workers with deliberately unresponsive requests, saves through the native bridge and recreates the Activity. The saved value must survive. The TLS negative test expects `https://10.0.2.2:18787` not to match the certificate.

## Focused recording and notification checks

`VoiceNotificationAcceptanceTest` uses the real Android recorder and background receiver with a synthetic protocol fixture. It does not call OpenAI. Build and install the signed release and its instrumentation APK as described above, then start `node tests/fixture-server.mjs` on the host.

Use this synthetic content for the untracked `acceptance-input.json`:

```json
{
  "dedicatedTestServer": true,
  "serverUrl": "http://127.0.0.1:19889",
  "username": "tester",
  "password": "test-password"
}
```

Copy the file to the same external app directory and run:

```bash
adb reverse tcp:19889 tcp:19889
adb shell pm grant de.openteam.mobile.publicapp android.permission.RECORD_AUDIO
adb shell pm grant de.openteam.mobile.publicapp android.permission.POST_NOTIFICATIONS
adb shell am instrument -w -e class de.openteam.mobile.VoiceNotificationAcceptanceTest \
  de.openteam.mobile.publicapp.test/androidx.test.runner.AndroidJUnitRunner
```

These three tests verify encoded audio duration across pause and resume, read notification removal while preserving unread chats, and protection against stale read receipts. Use a disposable emulator with Android API 33 or later for the notification permission command.

## Interpret results

Use the instrumentation result `OK (… tests)` as the success criterion. The adb exit code alone is insufficient.

Screenshots are written to the external app directory named `acceptance`. Keep raw evidence and credentials out of Git. Remove the test environment after use or protect it for later acceptance runs. Tests with fixed entity names require clean test data before repeating them.
